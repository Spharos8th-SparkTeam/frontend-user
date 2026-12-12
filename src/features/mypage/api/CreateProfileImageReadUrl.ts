import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createMediaS3Client } from "@/features/media/api/MediaS3Client";
import {
    DEFAULT_PROFILE_UPLOAD_PREFIX,
    readProfileUploadPrefix,
} from "@/features/media/api/MediaUploadConfig";

// 표시용 GET URL. 버킷이 private여도 브라우저에서 사진을 읽을 수 있게 한다.
export const PROFILE_IMAGE_READ_URL_EXPIRES_IN_SECONDS = 60 * 60;

export function readProfileObjectKey(value: string | undefined): string | undefined {
    const trimmed = value?.trim() ?? "";

    if (trimmed === "" || trimmed.startsWith("data:")) {
        return undefined;
    }

    if (trimmed.includes("..")) {
        return undefined;
    }

    const prefix = readProfileUploadPrefix() || DEFAULT_PROFILE_UPLOAD_PREFIX;
    const key = trimmed.replace(/^\/+/, "");

    // 백엔드 DTO 예시가 profiles/ 이라 현재 접두사와 함께 허용한다.
    if (key.startsWith(`${prefix}/`) || key.startsWith("profile/") || key.startsWith("profiles/")) {
        return key;
    }

    try {
        const url = new URL(trimmed);
        const objectKey = url.pathname.replace(/^\/+/, "");

        if (
            objectKey.startsWith(`${prefix}/`) ||
            objectKey.startsWith("profile/") ||
            objectKey.startsWith("profiles/")
        ) {
            return objectKey;
        }
    } catch {
        return undefined;
    }

    return undefined;
}

export async function createProfileImageReadUrl(
    profileImageKey: string,
): Promise<string | undefined> {
    const objectKey = readProfileObjectKey(profileImageKey);

    if (!objectKey) {
        return undefined;
    }

    const { client, config } = createMediaS3Client();
    const command = new GetObjectCommand({
        Bucket: config.bucketName,
        Key: objectKey,
    });

    return getSignedUrl(client, command, {
        expiresIn: PROFILE_IMAGE_READ_URL_EXPIRES_IN_SECONDS,
    });
}
