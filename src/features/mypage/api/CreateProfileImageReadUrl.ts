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

    const prefix = readProfileUploadPrefix() || DEFAULT_PROFILE_UPLOAD_PREFIX;
    const prefixes = [prefix, DEFAULT_PROFILE_UPLOAD_PREFIX, "profiles"];

    const fromPath = (value: string): string | undefined => {
        const path = value.replace(/^\/+/, "");

        for (const allowedPrefix of prefixes) {
            const marker = `${allowedPrefix}/`;

            if (path.startsWith(marker)) {
                return path;
            }

            const nestedIndex = path.indexOf(`/${marker}`);

            if (nestedIndex >= 0) {
                return path.slice(nestedIndex + 1);
            }
        }

        return undefined;
    };

    // 절대 URL은 query를 빼고 pathname만 object key로 본다.
    if (/^https?:\/\//i.test(trimmed)) {
        try {
            return fromPath(new URL(trimmed).pathname);
        } catch {
            return undefined;
        }
    }

    return fromPath(trimmed);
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
