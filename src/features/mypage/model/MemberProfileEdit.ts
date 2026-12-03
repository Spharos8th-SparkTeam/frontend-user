export const NICKNAME_MAX_LENGTH = 30;

export type NicknameCheckResult =
    | { ok: true; message: string }
    | { ok: false; message: string };

export function normalizeNickname(value: string): string {
    return value.trim();
}

// 회원 API의 profileImageKey를 화면용 URL로 쓴다. CDN 키만 오면 표시하지 않는다.
export function toDisplayProfileImageUrl(profileImageKey: string | undefined): string | undefined {
    if (!profileImageKey) {
        return undefined;
    }

    if (
        profileImageKey.startsWith("http://") ||
        profileImageKey.startsWith("https://") ||
        profileImageKey.startsWith("data:image/")
    ) {
        return profileImageKey;
    }

    return undefined;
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
