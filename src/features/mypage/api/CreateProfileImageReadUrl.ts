import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createMediaS3Client } from "@/features/media/api/MediaS3Client";
import {
    DEFAULT_PROFILE_UPLOAD_PREFIX,
    readProfileUploadPrefix,
} from "@/features/media/api/MediaUploadConfig";

// 표시용 GET URL. 버킷이 private여도 브라우저에서 사진을 읽을 수 있게 한다.
export const PROFILE_IMAGE_READ_URL_EXPIRES_IN_SECONDS = 60 * 60;

const PROFILE_OBJECT_UUID =
    "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PROFILE_OBJECT_EXT = "(?:jpe?g|png)";

function isAllowedProfilePrefix(prefix: string, configuredPrefix: string): boolean {
    return prefix === configuredPrefix || prefix === "profile" || prefix === "profiles";
}

function isProfileObjectKey(key: string): boolean {
    const configuredPrefix = readProfileUploadPrefix() || DEFAULT_PROFILE_UPLOAD_PREFIX;
    const pattern = new RegExp(
        `^([^/]+)/(?:${PROFILE_OBJECT_UUID}/)?${PROFILE_OBJECT_UUID}\\.${PROFILE_OBJECT_EXT}$`,
        "i",
    );
    const match = key.match(pattern);

    if (!match) {
        return false;
    }

    return isAllowedProfilePrefix(match[1], configuredPrefix);
}

export function readProfileObjectKey(value: string | undefined): string | undefined {
    const trimmed = value?.trim() ?? "";

    if (trimmed === "" || trimmed.startsWith("data:")) {
        return undefined;
    }

    if (trimmed.includes("..")) {
        return undefined;
    }

    const key = trimmed.replace(/^\/+/, "");

    // 접두사만 있는 경로는 거절하고, profile/{uuid}.ext 또는 profile/{memberId}/{uuid}.ext만 허용한다.
    if (isProfileObjectKey(key)) {
        return key;
    }

    try {
        const url = new URL(trimmed);
        const objectKey = url.pathname.replace(/^\/+/, "");

        if (isProfileObjectKey(objectKey)) {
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
