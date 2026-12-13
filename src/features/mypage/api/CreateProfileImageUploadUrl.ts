import { randomUUID } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createMediaS3Client } from "@/features/media/api/MediaS3Client";
import { issueMediaUploadGrantToken } from "@/features/media/api/MediaUploadGrantStore";
import {
    readProfileUploadPrefix,
    resolveMediaObjectPublicUrl,
} from "@/features/media/api/MediaUploadConfig";
import { MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS } from "@/features/media/model/MediaUpload";
import type {
    ProfileImageUploadUrlPayload,
    ProfileImageUploadUrlRequest,
} from "@/features/mypage/model/ProfileImageUpload";

function readProfileImageExtension(contentType: string): "png" | "jpg" | undefined {
    const normalized = contentType.trim().toLowerCase();

    if (normalized === "image/png") {
        return "png";
    }

    if (normalized === "image/jpeg") {
        return "jpg";
    }

    return undefined;
}

// 팀 버킷의 profile/ 아래에 바로 둔다. 예: profile/{uuid}.jpg
function buildProfileObjectKey(contentType: string): string {
    const extension = readProfileImageExtension(contentType);

    if (!extension) {
        throw new Error("지원하지 않는 파일 형식이에요.");
    }

    const prefix = readProfileUploadPrefix();

    return `${prefix}/${randomUUID()}.${extension}`;
}

export async function createProfileImageUploadUrl(params: {
    memberId: string;
    request: ProfileImageUploadUrlRequest;
}): Promise<ProfileImageUploadUrlPayload> {
    const { client, config } = createMediaS3Client();
    const contentType = params.request.contentType.trim().toLowerCase();
    const objectKey = buildProfileObjectKey(contentType);

    const command = new PutObjectCommand({
        Bucket: config.bucketName,
        Key: objectKey,
        ContentType: contentType,
        ContentLength: params.request.fileSize,
    });

    const uploadUrl = await getSignedUrl(client, command, {
        expiresIn: MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS,
        signableHeaders: new Set(["content-type", "content-length"]),
    });

    const publicUrl = resolveMediaObjectPublicUrl(objectKey);
    const { token: uploadGrant } = await issueMediaUploadGrantToken({
        memberId: params.memberId,
        objectKey,
        contentType,
        fileSize: params.request.fileSize,
    });

    return {
        uploadUrl,
        objectKey,
        publicUrl,
        contentType,
        expiresIn: MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS,
        uploadGrant,
        uploadHeaders: {
            "Content-Type": contentType,
        },
    };
}
