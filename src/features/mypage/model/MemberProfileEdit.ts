import {
    DEFAULT_PROFILE_UPLOAD_PREFIX,
    resolveMediaObjectPublicUrl,
} from "@/features/media/api/MediaUploadConfig";

export const NICKNAME_MAX_LENGTH = 30;

export type NicknameCheckResult =
    | { ok: true; message: string }
    | { ok: false; message: string };

export function normalizeNickname(value: string): string {
    return value.trim();
}

function isLikelyProfileObjectKey(value: string): boolean {
    const trimmed = value.trim();

    if (trimmed === "" || trimmed.includes("://") || trimmed.startsWith("data:")) {
        return false;
    }

    // profile/{uuid}.jpg 형태. 상품 키와 섞여도 / 가 있으면 object key로 본다.
    return (
        trimmed.startsWith(`${DEFAULT_PROFILE_UPLOAD_PREFIX}/`) ||
        trimmed.startsWith("profile/") ||
        (trimmed.includes("/") && !trimmed.includes(" "))
    );
}

// 회원 API의 profileImageKey를 화면용 URL로 쓴다. S3 object key면 공개 URL로 만든다.
export function toDisplayProfileImageUrl(profileImageKey: string | undefined): string | undefined {
    if (!profileImageKey) {
        return undefined;
    }

    const trimmed = profileImageKey.trim();

    if (trimmed === "") {
        return undefined;
    }

    if (
        trimmed.startsWith("http://") ||
        trimmed.startsWith("https://") ||
        trimmed.startsWith("data:image/")
    ) {
        return trimmed;
    }

    if (!isLikelyProfileObjectKey(trimmed)) {
        return undefined;
    }

    const publicUrl = resolveMediaObjectPublicUrl(trimmed);

    return publicUrl.trim() !== "" ? publicUrl : undefined;
}

export function validateNicknameInput(nickname: string): string | undefined {
    const normalized = normalizeNickname(nickname);

    if (normalized === "") {
        return "닉네임을 입력해 주세요.";
    }

    if (normalized.length > NICKNAME_MAX_LENGTH) {
        return `닉네임은 ${NICKNAME_MAX_LENGTH}자까지 입력할 수 있어요.`;
    }

    return undefined;
}
