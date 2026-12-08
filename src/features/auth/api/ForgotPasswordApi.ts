"use server";

import {
    isRecord,
    requestUserApi,
} from "@/features/auth/api/UserApiClient";
import {
    validateEmailInput,
    validateForgotCodeFormat,
    validatePasswordInput,
} from "@/features/auth/model/PasswordRule";

const PASSWORD_RESET_PURPOSE = "PASSWORD_RESET";

export type ForgotPasswordActionResult =
    | { ok: true; verificationToken?: string }
    | { ok: false; message: string; requiresVerification?: boolean };

function requireVerification(message: string): ForgotPasswordActionResult {
    return { ok: false, message, requiresVerification: true };
}

async function runForgotAction(
    action: () => Promise<ForgotPasswordActionResult>,
): Promise<ForgotPasswordActionResult> {
    try {
        return await action();
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error ? error.message : "회원 서비스 요청에 실패했습니다.",
        };
    }
}

// POST /api/v1/email/verifications (purpose=PASSWORD_RESET, 발송 201)
export async function sendForgotPasswordCode(email: string): Promise<ForgotPasswordActionResult> {
    const emailError = validateEmailInput(email);

    if (emailError) {
        return { ok: false, message: emailError };
    }

    return runForgotAction(async () => {
        // verificationCode 필드를 넣지 않아야 발송(201)이다.
        await requestUserApi("/api/v1/email/verifications", {
            method: "POST",
            body: JSON.stringify({
                email: email.trim(),
                purpose: PASSWORD_RESET_PURPOSE,
            }),
        });

        return { ok: true };
    });
}

// POST /api/v1/email/verifications (purpose=PASSWORD_RESET + verificationCode, 확인 200)
export async function confirmForgotPasswordCode(
    email: string,
    verificationCode: string,
): Promise<ForgotPasswordActionResult> {
    const emailError = validateEmailInput(email);

    if (emailError) {
        return { ok: false, message: emailError };
    }

    const formatError = validateForgotCodeFormat(verificationCode);

    if (formatError) {
        return { ok: false, message: formatError };
    }

    return runForgotAction(async () => {
        const body = await requestUserApi("/api/v1/email/verifications", {
            method: "POST",
            body: JSON.stringify({
                email: email.trim(),
                purpose: PASSWORD_RESET_PURPOSE,
                verificationCode: verificationCode.trim(),
            }),
        });

        if (
            !isRecord(body) ||
            typeof body.verificationToken !== "string" ||
            body.verificationToken.trim() === ""
        ) {
            return { ok: false, message: "이메일 인증 응답에 증표가 없습니다." };
        }

        return { ok: true, verificationToken: body.verificationToken.trim() };
    });
}

// POST /api/v1/auth/password/reset. 로그인 없이 PASSWORD_RESET 증표로 비밀번호를 바꾼다.
export async function resetForgotPassword(input: {
    email: string;
    password: string;
    verificationToken: string;
}): Promise<ForgotPasswordActionResult> {
    const emailError = validateEmailInput(input.email);

    if (emailError) {
        return { ok: false, message: emailError };
    }

    const passwordError = validatePasswordInput(input.password);

    if (passwordError) {
        return { ok: false, message: passwordError };
    }

    const token = input.verificationToken.trim();

    if (token === "") {
        return requireVerification("이메일 인증을 완료해 주세요.");
    }

    return runForgotAction(async () => {
        await requestUserApi("/api/v1/auth/password/reset", {
            method: "POST",
            body: JSON.stringify({
                email: input.email.trim(),
                password: input.password,
                verificationToken: token,
            }),
        });

        return { ok: true };
    });
}
