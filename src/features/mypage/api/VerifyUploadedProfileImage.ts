import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { createMediaS3Client } from "@/features/media/api/MediaS3Client";
import { readMediaUploadGrantFromToken } from "@/features/media/api/MediaUploadGrantStore";
import {
    DEFAULT_PROFILE_UPLOAD_PREFIX,
    readProfileUploadPrefix,
} from "@/features/media/api/MediaUploadConfig";
import { PROFILE_IMAGE_MAX_INPUT_BYTES } from "@/features/mypage/model/ProfileImage";
import { isProfileImageUploadContentType } from "@/features/mypage/model/ProfileImageUpload";

export type VerifyUploadedProfileImageResult =
    { ok: true; objectKey: string } | { ok: false; message: string };

const PROFILE_OBJECT_FILE_NAME_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg)$/i;

function normalizeContentType(value: string | undefined): string {
    return (value ?? "").trim().toLowerCase().split(";")[0]?.trim() ?? "";
}

function isAllowedProfileObjectKey(objectKey: string): boolean {
    const prefix = readProfileUploadPrefix() || DEFAULT_PROFILE_UPLOAD_PREFIX;
    const prefixes = new Set([prefix, DEFAULT_PROFILE_UPLOAD_PREFIX, "profiles"]);

    for (const allowedPrefix of prefixes) {
        const head = `${allowedPrefix}/`;

        if (!objectKey.startsWith(head)) {
            continue;
        }

        const fileName = objectKey.slice(head.length);

        return PROFILE_OBJECT_FILE_NAME_PATTERN.test(fileName);
    }

    return false;
}

// PATCH 전에 grant로 업로더를 확인하고, S3 Head로 존재·형식·용량을 확인한다.
export async function verifyUploadedProfileImage(input: {
    memberId: string;
    objectKey: string;
    uploadGrant: string | undefined;
}): Promise<VerifyUploadedProfileImageResult> {
    const trimmed = input.objectKey.trim();
    const memberId = input.memberId.trim();
    const uploadGrant = input.uploadGrant?.trim() ?? "";

    if (!isAllowedProfileObjectKey(trimmed)) {
        return { ok: false, message: "프로필 사진 경로가 올바르지 않아요." };
    }

    if (memberId === "" || uploadGrant === "") {
        return { ok: false, message: "업로드 증표가 필요해요. 사진을 다시 올려 주세요." };
    }

    const grant = await readMediaUploadGrantFromToken(uploadGrant, {
        memberId,
        objectKey: trimmed,
    });

    if (!grant) {
        return { ok: false, message: "업로드 증표가 올바르지 않아요. 사진을 다시 올려 주세요." };
    }

    try {
        const { client, config } = createMediaS3Client();
        const head = await client.send(
            new HeadObjectCommand({
                Bucket: config.bucketName,
                Key: trimmed,
            }),
        );
        const contentType = normalizeContentType(head.ContentType);
        const fileSize = head.ContentLength;

        if (!isProfileImageUploadContentType(contentType)) {
            return { ok: false, message: "png, jpg 파일만 저장할 수 있어요." };
        }

        if (typeof fileSize !== "number" || fileSize <= 0) {
            return { ok: false, message: "프로필 사진 크기를 확인하지 못했어요." };
        }

        if (fileSize > PROFILE_IMAGE_MAX_INPUT_BYTES) {
            return {
                ok: false,
                message: "사진 용량이 2MB를 넘어요. 더 작은 파일을 선택해 주세요.",
            };
        }

        if (contentType !== grant.contentType || fileSize !== grant.fileSize) {
            return { ok: false, message: "업로드한 프로필 사진 정보가 요청과 다릅니다." };
        }

        return { ok: true, objectKey: trimmed };
    } catch (error) {
        const name =
            error && typeof error === "object" && "name" in error ? String(error.name) : "";
        const status =
            error &&
            typeof error === "object" &&
            "$metadata" in error &&
            error.$metadata &&
            typeof error.$metadata === "object" &&
            "httpStatusCode" in error.$metadata
                ? Number(error.$metadata.httpStatusCode)
                : undefined;

        if (name === "NotFound" || name === "NoSuchKey" || status === 404) {
            return {
                ok: false,
                message: "업로드한 프로필 사진을 찾지 못했어요. 다시 올려 주세요.",
            };
        }

        return { ok: false, message: "프로필 사진 확인에 실패했어요. 잠시 후 다시 시도해 주세요." };
    }
}
