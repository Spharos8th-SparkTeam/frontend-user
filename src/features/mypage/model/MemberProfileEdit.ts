export const NICKNAME_MAX_LENGTH = 30;

export type NicknameCheckResult =
    | { ok: true; message: string }
    | { ok: false; message: string };

export function normalizeNickname(value: string): string {
    return value.trim();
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
