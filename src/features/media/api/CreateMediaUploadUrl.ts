import { randomUUID } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createMediaS3Client } from "@/features/media/api/MediaS3Client";
import { issueMediaUploadGrantToken } from "@/features/media/api/MediaUploadGrantStore";
import {
    MEDIA_UPLOAD_PURPOSE,
    MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS,
    readMediaExtensionForContentType,
    type MediaUploadUrlPayload,
    type MediaUploadUrlRequest,
} from "@/features/media/model/MediaUpload";

function buildObjectKey(params: {
    uploadPrefix: string;
    memberId: string;
    contentType: string;
}): string {
    const extension = readMediaExtensionForContentType(params.contentType);

    if (!extension) {
        throw new Error("지원하지 않는 파일 형식이에요.");
    }

    // 클라이언트 fileName은 object key로 쓰지 않는다. 경로 조작·충돌을 막기 위함이다.
    return `${params.uploadPrefix}/${params.memberId}/${randomUUID()}.${extension}`;
}

export async function createMediaUploadUrl(params: {
    memberId: string;
    request: MediaUploadUrlRequest;
}): Promise<MediaUploadUrlPayload> {
    const { client, config } = createMediaS3Client();
    const contentType = params.request.contentType.trim().toLowerCase();
    const purpose = params.request.purpose ?? MEDIA_UPLOAD_PURPOSE.PRODUCT;
    const uploadPrefix =
        purpose === MEDIA_UPLOAD_PURPOSE.CHAT
            ? config.chatUploadPrefix
            : config.productUploadPrefix;
    const objectKey = buildObjectKey({
        uploadPrefix,
        memberId: params.memberId,
        contentType,
    });

    // ContentLength를 서명에 넣어 검증한 크기보다 큰 PUT을 S3에서 거절한다.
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

    // grant TTL은 URL보다 길다. 만료 직후 끝난 PUT·지연 TEMP도 같은 토큰으로 검증한다.
    const { token: uploadGrant } = await issueMediaUploadGrantToken({
        memberId: params.memberId,
        objectKey,
        contentType,
        fileSize: params.request.fileSize,
    });

    return {
        uploadUrl,
        objectKey,
        contentType,
        expiresIn: MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS,
        uploadGrant,
        uploadHeaders: {
            "Content-Type": contentType,
        },
    };
}
