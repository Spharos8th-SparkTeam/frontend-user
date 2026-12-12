import { PROFILE_IMAGE_MAX_INPUT_BYTES } from "@/features/mypage/model/ProfileImage";

export const PROFILE_IMAGE_UPLOAD_URL_PATH = "/api/profile/upload-url";

export const PROFILE_IMAGE_UPLOAD_CONTENT_TYPES = ["image/png", "image/jpeg"] as const;

export type ProfileImageUploadContentType = (typeof PROFILE_IMAGE_UPLOAD_CONTENT_TYPES)[number];

export type ProfileImageUploadUrlRequest = {
    contentType: ProfileImageUploadContentType;
    fileSize: number;
};

export type ProfileImageUploadUrlPayload = {
    uploadUrl: string;
    objectKey: string;
    publicUrl: string;
    contentType: string;
    expiresIn: number;
    // 회원·object key를 묶은 서명 증표. 프로필 저장 때 소유자 확인에 쓴다.
    uploadGrant: string;
    uploadHeaders: {
        "Content-Type": string;
    };
};

export type ProfileImageUploadUrlResult =
    | { ok: true; data: ProfileImageUploadUrlPayload }
    | { ok: false; message: string; status?: number };

export type ProfileImageUploadFileResult =
    | { ok: true; objectKey: string; publicUrl: string; uploadGrant: string }
    | { ok: false; message: string };

export function isProfileImageUploadContentType(
    value: string,
): value is ProfileImageUploadContentType {
    return (PROFILE_IMAGE_UPLOAD_CONTENT_TYPES as readonly string[]).includes(
        value.trim().toLowerCase(),
    );
}

export function validateProfileImageUploadUrlRequest(
    value: unknown,
): { ok: true; data: ProfileImageUploadUrlRequest } | { ok: false; message: string } {
    if (typeof value !== "object" || value === null) {
        return { ok: false, message: "업로드 요청 본문이 올바르지 않아요." };
    }

    const record = value as Record<string, unknown>;
    const contentType =
        typeof record.contentType === "string" ? record.contentType.trim().toLowerCase() : "";
    const fileSize = typeof record.fileSize === "number" ? record.fileSize : Number.NaN;

    if (!isProfileImageUploadContentType(contentType)) {
        return { ok: false, message: "png, jpg 파일만 업로드할 수 있어요." };
    }

    if (!Number.isFinite(fileSize) || !Number.isInteger(fileSize) || fileSize <= 0) {
        return { ok: false, message: "파일 크기(fileSize)가 올바르지 않아요." };
    }

    if (fileSize > PROFILE_IMAGE_MAX_INPUT_BYTES) {
        return {
            ok: false,
            message: "사진 용량이 2MB를 넘어요. 더 작은 파일을 선택해 주세요.",
        };
    }

    return {
        ok: true,
        data: {
            contentType,
            fileSize,
        },
    };
}
