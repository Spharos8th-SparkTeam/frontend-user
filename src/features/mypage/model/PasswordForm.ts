export const PASSWORD_HINT = "10~20자, 숫자·대문자·소문자·특수기호(! ~ - * ^) 중 3종류 이상";
export const CODE_HINT = "인증번호는 6자리입니다.";
export const CODE_TTL_MS = 10 * 60 * 1000;

export function validatePasswordInput(password: string): string | undefined {
    if (password.length < 10 || password.length > 20) {
        return "비밀번호는 10~20자로 입력해 주세요.";
    }

    if (!/^[A-Za-z0-9!~*^-]+$/.test(password)) {
        return "특수기호는 ! ~ - * ^ 만 사용할 수 있어요.";
    }

    const kinds = [/\d/, /[A-Z]/, /[a-z]/, /[!~*^-]/].filter((pattern) => pattern.test(password));

    if (kinds.length < 3) {
        return "숫자, 대문자, 소문자, 특수기호(! ~ - * ^) 중 3종류 이상을 조합해 주세요.";
    }

    return undefined;
}

export function validateVerificationCode(code: string): string | undefined {
    if (!/^\d{6}$/.test(code)) {
        return "인증번호는 6자리 숫자로 입력해 주세요.";
    }

    return undefined;
}

export function formatCodeRemain(ms: number): string {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");

    return `남은 시간 ${minutes}:${seconds}`;
}
