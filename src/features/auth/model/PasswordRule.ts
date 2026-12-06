export const PASSWORD_HINT = "10~20자, 숫자·대문자·소문자·특수기호(! ~ - * ^) 중 3종류 이상";
export const CODE_HINT = "인증번호는 6자리입니다.";
export const CODE_TTL_MS = 10 * 60 * 1000;
// 와이어프레임 프로토타입 테스트 번호. 이메일 purpose 연동 전 스텁에서만 사용한다.
export const FORGOT_PROTOTYPE_CODE = "5825";
export const FORGOT_CODE_HINT = `프로토타입 테스트 번호는 ${FORGOT_PROTOTYPE_CODE}예요.`;
export const FORGOT_CONFIRM_ATTEMPT_LIMIT = 5;
export const FORGOT_RESET_ATTEMPT_LIMIT = 5;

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

// 화면에서는 형식만 확인하고, 코드 판정·시도 횟수는 서버에 맡긴다.
export function validateForgotCodeFormat(code: string): string | undefined {
    if (!/^\d{4}$/.test(code.trim())) {
        return "인증번호는 4자리 숫자예요.";
    }

    return undefined;
}

// 스텁 서버 판정: 프로토타입 테스트 번호만 허용한다. purpose 연동 후 실제 발송 코드 검증으로 교체한다.
export function isForgotPrototypeCode(code: string): boolean {
    return code.trim() === FORGOT_PROTOTYPE_CODE;
}

export function validateEmailInput(email: string): string | undefined {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return "이메일 형식을 확인해 주세요.";
    }

    return undefined;
}

export function formatCodeRemain(ms: number): string {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");

    return `남은 시간 ${minutes}:${seconds}`;
}
