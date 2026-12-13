// S3 Presigned URL 발급용 서버 환경변수. 값은 소스에 두지 않는다.

export type MediaS3Config = {
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucketName: string;
    // 상품 미디어 object key 접두사. 기본 product
    productUploadPrefix: string;
    // 채팅 미디어 object key 접두사. 기본 chat
    chatUploadPrefix: string;
};

function normalizeUploadPrefix(value: string, fallback: string): string {
    return (value.trim() || fallback).replace(/^\/+|\/+$/g, "");
}

export function readMediaS3Config(): MediaS3Config {
    const region = process.env.AWS_REGION?.trim() ?? "";
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim() ?? "";
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim() ?? "";
    const bucketName = process.env.S3_BUCKET_NAME?.trim() ?? "";
    const productUploadPrefix = normalizeUploadPrefix(
        process.env.S3_UPLOAD_PREFIX ?? "",
        "product",
    );
    const chatUploadPrefix = normalizeUploadPrefix(
        process.env.S3_CHAT_UPLOAD_PREFIX ?? "",
        "chat",
    );

    if (!region) {
        throw new Error("AWS_REGION이 없습니다.");
    }

    if (!accessKeyId) {
        throw new Error("AWS_ACCESS_KEY_ID가 없습니다.");
    }

    if (!secretAccessKey) {
        throw new Error("AWS_SECRET_ACCESS_KEY가 없습니다.");
    }

    if (!bucketName) {
        throw new Error("S3_BUCKET_NAME이 없습니다.");
    }

    return {
        region,
        accessKeyId,
        secretAccessKey,
        bucketName,
        productUploadPrefix,
        chatUploadPrefix,
    };
}
