import { S3Client } from "@aws-sdk/client-s3";
import { readMediaS3Config, type MediaS3Config } from "@/features/media/api/MediaUploadConfig";

export function createMediaS3Client(): { client: S3Client; config: MediaS3Config } {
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
