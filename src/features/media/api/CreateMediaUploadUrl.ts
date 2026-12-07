import { randomUUID } from "node:crypto";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { readMediaS3Config } from "@/features/media/api/MediaUploadConfig";
import {
    MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS,
    readMediaExtensionForContentType,
    type MediaUploadUrlPayload,
    type MediaUploadUrlRequest,
} from "@/features/media/model/MediaUpload";

function createS3Client() {
    const config = readMediaS3Config();

    return {
        config,
        client: new S3Client({
            region: config.region,
            credentials: {
                accessKeyId: config.accessKeyId,
                secretAccessKey: config.secretAccessKey,
            },
            // 브라우저 PUT에는 체크섬 헤더를 안 보내므로, URL에 CRC32가 붙지 않게 한다.
            requestChecksumCalculation: "WHEN_REQUIRED",
            responseChecksumValidation: "WHEN_REQUIRED",
        }),
    };
}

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
    const { client, config } = createS3Client();
    const objectKey = buildObjectKey({
        uploadPrefix: config.uploadPrefix,
        memberId: params.memberId,
        contentType: params.request.contentType,
    });

    // ContentLength는 서명하지 않는다. 브라우저가 body 기준으로 넣고, CORS preflight도 단순해진다.
    // fileSize는 URL 발급 전 검증용으로만 쓴다.
    const command = new PutObjectCommand({
        Bucket: config.bucketName,
        Key: objectKey,
        ContentType: params.request.contentType,
    });

    const uploadUrl = await getSignedUrl(client, command, {
        expiresIn: MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS,
        // SDK 기본값은 content-type을 서명에서 빼므로, PUT 시 형식 불일치를 막기 위해 포함한다.
        signableHeaders: new Set(["content-type"]),
    });

    return {
        uploadUrl,
        objectKey,
        contentType: params.request.contentType,
        expiresIn: MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS,
        uploadHeaders: {
            "Content-Type": params.request.contentType,
        },
    };
}
