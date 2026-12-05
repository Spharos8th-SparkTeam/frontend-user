"use server";

import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import {
    readUserApiErrorMessage,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import {
    CODE_TTL_MS,
    FORGOT_CONFIRM_ATTEMPT_LIMIT,
    FORGOT_RESET_ATTEMPT_LIMIT,
    validateEmailInput,
    validateForgotVerificationCode,
    validatePasswordInput,
} from "@/features/auth/model/PasswordRule";

// TODO(#76): 회원 서비스 email purpose(비밀번호 찾기) 확정 후
// POST /api/v1/email/verifications 연동. 명세는 현재 SIGNUP만 확인되어 발명하지 않는다.
// 실 reset 호출은 FORGOT_PASSWORD_RESET_ENABLED=true 일 때만 연다.

export type ForgotPasswordActionResult =
    | { ok: true; verificationToken?: string; stubbed?: boolean }
    | { ok: false; message: string };

type PendingChallenge = {
    email: string;
    sentAt: number;
    confirmAttempts: number;
};

type ResetProof = {
    email: string;
    token: string;
    exp: number;
    resetAttempts: number;
};

const PENDING_COOKIE = "respark-forgot-pending";
const PROOF_COOKIE = "respark-forgot-proof";

const CHALLENGE_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.floor(CODE_TTL_MS / 1000),
};

function isForgotPasswordResetEnabled(): boolean {
    return process.env.FORGOT_PASSWORD_RESET_ENABLED === "true";
}

function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

function readPending(raw: string | undefined): PendingChallenge | undefined {
    if (!raw) {
        return undefined;
    }

    try {
        const parsed = JSON.parse(raw) as unknown;

        if (
            !parsed ||
            typeof parsed !== "object" ||
            typeof (parsed as PendingChallenge).email !== "string" ||
            typeof (parsed as PendingChallenge).sentAt !== "number"
        ) {
            return undefined;
        }

        const confirmAttempts = (parsed as PendingChallenge).confirmAttempts;

        return {
            email: (parsed as PendingChallenge).email,
            sentAt: (parsed as PendingChallenge).sentAt,
            confirmAttempts: typeof confirmAttempts === "number" ? confirmAttempts : 0,
        };
    } catch {
        return undefined;
    }
}

function readProof(raw: string | undefined): ResetProof | undefined {
    if (!raw) {
        return undefined;
    }

    try {
        const parsed = JSON.parse(raw) as unknown;

        if (
            !parsed ||
            typeof parsed !== "object" ||
            typeof (parsed as ResetProof).email !== "string" ||
            typeof (parsed as ResetProof).token !== "string" ||
            typeof (parsed as ResetProof).exp !== "number"
        ) {
            return undefined;
        }

        const resetAttempts = (parsed as ResetProof).resetAttempts;

        return {
            email: (parsed as ResetProof).email,
            token: (parsed as ResetProof).token,
            exp: (parsed as ResetProof).exp,
            resetAttempts: typeof resetAttempts === "number" ? resetAttempts : 0,
        };
    } catch {
        return undefined;
    }
}

async function clearForgotChallengeCookies(): Promise<void> {
    const jar = await cookies();

    jar.delete(PENDING_COOKIE);
    jar.delete(PROOF_COOKIE);
}

// 이메일 인증 발송 준비. purpose 확정 전이라 외부 발송 API는 호출하지 않는다.
export async function sendForgotPasswordCode(email: string): Promise<ForgotPasswordActionResult> {
    const emailError = validateEmailInput(email);

    if (emailError) {
        return { ok: false, message: emailError };
    }

    const jar = await cookies();
    const pending: PendingChallenge = {
        email: normalizeEmail(email),
        sentAt: Date.now(),
        confirmAttempts: 0,
    };

    jar.set(PENDING_COOKIE, JSON.stringify(pending), CHALLENGE_COOKIE_OPTIONS);
    jar.delete(PROOF_COOKIE);

    return { ok: true };
}

export async function confirmForgotPasswordCode(
    email: string,
    verificationCode: string,
): Promise<ForgotPasswordActionResult> {
    const emailError = validateEmailInput(email);

    if (emailError) {
        return { ok: false, message: emailError };
    }

    const jar = await cookies();
    const pending = readPending(jar.get(PENDING_COOKIE)?.value);
    const normalized = normalizeEmail(email);

    if (!pending || pending.email !== normalized) {
        return { ok: false, message: "인증번호를 먼저 발송해 주세요." };
    }

    if (Date.now() - pending.sentAt > CODE_TTL_MS) {
        jar.delete(PENDING_COOKIE);
        return { ok: false, message: "인증번호가 만료되었습니다. 다시 발송해 주세요." };
    }

    if (pending.confirmAttempts >= FORGOT_CONFIRM_ATTEMPT_LIMIT) {
        jar.delete(PENDING_COOKIE);
        return {
            ok: false,
            message: "인증 시도 횟수를 초과했습니다. 인증번호를 다시 발송해 주세요.",
        };
    }

    const codeError = validateForgotVerificationCode(verificationCode);

    if (codeError) {
        const nextAttempts = pending.confirmAttempts + 1;
        const nextPending: PendingChallenge = {
            ...pending,
            confirmAttempts: nextAttempts,
        };

        if (nextAttempts >= FORGOT_CONFIRM_ATTEMPT_LIMIT) {
            jar.delete(PENDING_COOKIE);
            return {
                ok: false,
                message: "인증 시도 횟수를 초과했습니다. 인증번호를 다시 발송해 주세요.",
            };
        }

        jar.set(PENDING_COOKIE, JSON.stringify(nextPending), CHALLENGE_COOKIE_OPTIONS);

        return { ok: false, message: codeError };
    }

    const token = randomUUID();
    const proof: ResetProof = {
        email: normalized,
        token,
        exp: Date.now() + CODE_TTL_MS,
        resetAttempts: 0,
    };

    jar.set(PROOF_COOKIE, JSON.stringify(proof), CHALLENGE_COOKIE_OPTIONS);
    jar.delete(PENDING_COOKIE);

    return { ok: true, verificationToken: token };
}

// POST /api/v1/auth/password/reset. 본문은 명세대로 email·password만 보낸다.
// 이메일 purpose 연동 전에는 기본으로 실호출하지 않는다.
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
        return { ok: false, message: "이메일 인증을 완료해 주세요." };
    }

    const jar = await cookies();
    const proof = readProof(jar.get(PROOF_COOKIE)?.value);
    const normalized = normalizeEmail(input.email);

    if (!proof || proof.email !== normalized || proof.token !== token) {
        return { ok: false, message: "이메일 인증을 완료해 주세요." };
    }

    if (Date.now() > proof.exp) {
        jar.delete(PROOF_COOKIE);
        return { ok: false, message: "이메일 인증이 만료되었습니다. 다시 인증해 주세요." };
    }

    if (proof.resetAttempts >= FORGOT_RESET_ATTEMPT_LIMIT) {
        await clearForgotChallengeCookies();
        return {
            ok: false,
            message: "비밀번호 변경 시도 횟수를 초과했습니다. 처음부터 다시 시도해 주세요.",
        };
    }

    if (!isForgotPasswordResetEnabled()) {
        await clearForgotChallengeCookies();

        // 스텁: 화면 흐름만 통과. 서버 비밀번호는 바꾸지 않는다.
        return { ok: true, stubbed: true };
    }

    try {
        const response = await requestUserApiResponse("/api/v1/auth/password/reset", {
            method: "POST",
            body: JSON.stringify({
                email: normalized,
                password: input.password,
            }),
        });

        if (!response.ok) {
            const nextAttempts = proof.resetAttempts + 1;
            const detail = await readUserApiErrorMessage(response);

            if (nextAttempts >= FORGOT_RESET_ATTEMPT_LIMIT) {
                await clearForgotChallengeCookies();
                return {
                    ok: false,
                    message:
                        detail ??
                        "비밀번호 변경 시도 횟수를 초과했습니다. 처음부터 다시 시도해 주세요.",
                };
            }

            jar.set(
                PROOF_COOKIE,
                JSON.stringify({ ...proof, resetAttempts: nextAttempts }),
                CHALLENGE_COOKIE_OPTIONS,
            );

            return {
                ok: false,
                message:
                    detail ?? `회원 서비스 응답 ${response.status}. /api/v1/auth/password/reset`,
            };
        }

        await clearForgotChallengeCookies();

        return { ok: true };
    } catch (error) {
        const nextAttempts = proof.resetAttempts + 1;

        if (nextAttempts >= FORGOT_RESET_ATTEMPT_LIMIT) {
            await clearForgotChallengeCookies();
            return {
                ok: false,
                message: "비밀번호 변경 시도 횟수를 초과했습니다. 처음부터 다시 시도해 주세요.",
            };
        }

        jar.set(
            PROOF_COOKIE,
            JSON.stringify({ ...proof, resetAttempts: nextAttempts }),
            CHALLENGE_COOKIE_OPTIONS,
        );

        return {
            ok: false,
            message:
                error instanceof Error ? error.message : "비밀번호를 변경하지 못했습니다.",
        };
    }
}
