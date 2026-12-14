import { randomUUID } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createMediaS3Client } from "@/features/media/api/MediaS3Client";
import { readProfileUploadPrefix } from "@/features/media/api/MediaUploadConfig";
import { issueMediaUploadGrantToken } from "@/features/media/api/MediaUploadGrantStore";
import {
    MEDIA_UPLOAD_PURPOSE,
    MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS,
    readMediaExtensionForContentType,
    type MediaUploadUrlPayload,
    type MediaUploadUrlRequest,
} from "@/features/media/model/MediaUpload";

const MEMBER_UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function buildObjectKey(params: {
    uploadPrefix: string;
    contentType: string;
    purpose: string;
    memberId: string;
}): string {
    const extension = readMediaExtensionForContentType(params.contentType);

    if (!extension) {
        throw new Error("지원하지 않는 파일 형식이에요.");
    }

    // 클라이언트 fileName은 object key로 쓰지 않는다. 경로 조작·충돌을 막기 위함이다.
    // 상품: {prefix}/{uuid}.ext. 채팅·프로필: {prefix}/{memberId}/{uuid}.ext
    if (
        params.purpose === MEDIA_UPLOAD_PURPOSE.CHAT ||
        params.purpose === MEDIA_UPLOAD_PURPOSE.PROFILE
    ) {
        const memberId = params.memberId.trim();

        if (!MEMBER_UUID_PATTERN.test(memberId)) {
            throw new Error("업로드 회원 정보가 올바르지 않아요.");
        }

        return `${params.uploadPrefix}/${memberId}/${randomUUID()}.${extension}`;
    }

    return `${params.uploadPrefix}/${randomUUID()}.${extension}`;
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
            : purpose === MEDIA_UPLOAD_PURPOSE.PROFILE
              ? readProfileUploadPrefix()
              : config.productUploadPrefix;
    const objectKey = buildObjectKey({
        uploadPrefix,
        contentType,
        purpose,
        memberId: params.memberId,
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
