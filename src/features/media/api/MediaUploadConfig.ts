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

export const DEFAULT_PROFILE_UPLOAD_PREFIX = "profile";

export function readProfileUploadPrefix(): string {
    return normalizeUploadPrefix(
        process.env.S3_PROFILE_UPLOAD_PREFIX ?? "",
        DEFAULT_PROFILE_UPLOAD_PREFIX,
    );
}

// object key·상대 경로를 브라우저가 읽을 공개 URL로 만든다.
export function resolveMediaObjectPublicUrl(objectKey: string): string {
    const value = objectKey.trim();

    if (value === "") {
        return "";
    }

    if (value.startsWith("http://") || value.startsWith("https://")) {
        return value;
    }

    const base = process.env.PRODUCT_MEDIA_BASE_URL?.trim().replace(/\/$/, "");
    const path = value.startsWith("/") ? value : `/${value}`;

    if (base) {
        return `${base}${path}`;
    }

    const bucket = process.env.S3_BUCKET_NAME?.trim();
    const region = process.env.AWS_REGION?.trim() || "ap-northeast-2";

    if (!bucket) {
        return "";
    }

    return `https://${bucket}.s3.${region}.amazonaws.com${path}`;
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
    const chatUploadPrefix = normalizeUploadPrefix(process.env.S3_CHAT_UPLOAD_PREFIX ?? "", "chat");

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
