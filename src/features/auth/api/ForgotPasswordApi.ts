"use server";

import {
    isRecord,
    requestUserApi,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import {
    validateEmailInput,
    validateForgotCodeFormat,
    validatePasswordInput,
} from "@/features/auth/model/PasswordRule";

const PASSWORD_RESET_PURPOSE = "PASSWORD_RESET";

// 회원 서비스 ErrorCode: 다른 탭 재발송으로 무효(4004)·만료(4005)·기소진(4006).
// 화면에서 기존 증표를 지우고 재인증을 유도한다.
const EMAIL_NOT_VERIFIED_CODE = 4004;
const EMAIL_VERIFICATION_EXPIRED_CODE = 4005;
const EMAIL_VERIFICATION_ALREADY_USED_CODE = 4006;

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

async function readPasswordResetFailure(
    response: Response,
): Promise<{ message: string; code?: number }> {
    try {
        const body: unknown = await response.json();

        if (isRecord(body)) {
            const code = typeof body.code === "number" ? body.code : undefined;
            let detail: string | undefined;

            if (typeof body.message === "string" && body.message.trim() !== "") {
                detail = body.message.trim();
            } else if (typeof body.detail === "string" && body.detail.trim() !== "") {
                detail = body.detail.trim();
            } else if (typeof body.error === "string" && body.error.trim() !== "") {
                detail = body.error.trim();
            }

            return {
                code,
                message:
                    detail ??
                    `회원 서비스 응답 ${response.status}. /api/v1/auth/password/reset`,
            };
        }
    } catch {
        // 본문 파싱 실패 시 status만으로 안내한다.
    }

    return {
        message: `회원 서비스 응답 ${response.status}. /api/v1/auth/password/reset`,
    };
}

function isExpiredOrConsumedProof(code: number | undefined, message: string): boolean {
    if (
        code === EMAIL_NOT_VERIFIED_CODE ||
        code === EMAIL_VERIFICATION_EXPIRED_CODE ||
        code === EMAIL_VERIFICATION_ALREADY_USED_CODE
    ) {
        return true;
    }

    // 게이트웨이·구버전 응답에 code가 없을 때 메시지 기준으로 재인증을 유도한다.
    return /만료|이미 사용|기소진|인증을 완료/.test(message);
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
        const response = await requestUserApiResponse("/api/v1/auth/password/reset", {
            method: "POST",
            body: JSON.stringify({
                email: input.email.trim(),
                password: input.password,
                verificationToken: token,
            }),
        });

        if (!response.ok) {
            const failure = await readPasswordResetFailure(response);

            if (isExpiredOrConsumedProof(failure.code, failure.message)) {
                return requireVerification(failure.message);
            }

            return { ok: false, message: failure.message };
        }

        return { ok: true };
    });
}
