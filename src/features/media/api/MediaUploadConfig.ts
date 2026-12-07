// S3 Presigned URL 발급용 서버 환경변수. 값은 소스에 두지 않는다.

export type MediaS3Config = {
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucketName: string;
    uploadPrefix: string;
};

export function readMediaS3Config(): MediaS3Config {
    const region = process.env.AWS_REGION?.trim() ?? "";
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim() ?? "";
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim() ?? "";
    const bucketName = process.env.S3_BUCKET_NAME?.trim() ?? "";
    const uploadPrefix = (process.env.S3_UPLOAD_PREFIX?.trim() || "uploads").replace(
        /^\/+|\/+$/g,
        "",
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
        uploadPrefix,
    };
}
