"use server";

import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import {
    readUserApiErrorMessage,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import { canCallForgotPasswordResetApi } from "@/features/auth/model/ForgotPasswordGate";
import {
    CODE_TTL_MS,
    FORGOT_CODE_HINT,
    FORGOT_CONFIRM_ATTEMPT_LIMIT,
    FORGOT_RESET_ATTEMPT_LIMIT,
    isForgotPrototypeCode,
    validateEmailInput,
    validateForgotCodeFormat,
    validatePasswordInput,
} from "@/features/auth/model/PasswordRule";

// TODO(#76): 회원 서비스 email purpose(비밀번호 찾기) 확정 후
// POST /api/v1/email/verifications 연동. 명세는 현재 SIGNUP만 확인되어 발명하지 않는다.
// 실 reset 호출은 재설정 전용 서버 증표 검증이 연결된 뒤에만 연다.

export type ForgotPasswordActionResult =
    | { ok: true; verificationToken?: string; stubbed?: boolean }
    | { ok: false; message: string; requiresVerification?: boolean };

type PendingChallenge = {
    email: string;
    sentAt: number;
    confirmAttempts: number;
};

type ResetProof = {
    email: string;
    exp: number;
    resetAttempts: number;
    consumed: boolean;
};

// 쿠키에는 opaque id만 두고, 시도 횟수·소진 여부는 서버 메모리에 보관한다.
// 프로세스 재시작 시 무효가 되며, 회원 서비스 증표 API 연동 후 이 저장소를 교체한다.
const pendingStore = new Map<string, PendingChallenge>();
const proofStore = new Map<string, ResetProof>();

const PENDING_COOKIE = "respark-forgot-pending";
const PROOF_COOKIE = "respark-forgot-proof";

const CHALLENGE_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.floor(CODE_TTL_MS / 1000),
};

function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

function readOpaqueId(raw: string | undefined): string | undefined {
    if (!raw) {
        return undefined;
    }

    const trimmed = raw.trim();

    return trimmed === "" ? undefined : trimmed;
}

async function clearForgotChallengeCookies(): Promise<void> {
    const jar = await cookies();
    const pendingId = readOpaqueId(jar.get(PENDING_COOKIE)?.value);
    const proofId = readOpaqueId(jar.get(PROOF_COOKIE)?.value);

    if (pendingId) {
        pendingStore.delete(pendingId);
    }

    if (proofId) {
        proofStore.delete(proofId);
    }

    jar.delete(PENDING_COOKIE);
    jar.delete(PROOF_COOKIE);
}

function requireVerification(message: string): ForgotPasswordActionResult {
    return { ok: false, message, requiresVerification: true };
}

// 이메일 인증 발송 준비. purpose 확정 전이라 외부 발송 API는 호출하지 않는다.
export async function sendForgotPasswordCode(email: string): Promise<ForgotPasswordActionResult> {
    const emailError = validateEmailInput(email);

    if (emailError) {
        return { ok: false, message: emailError };
    }

    const jar = await cookies();
    const previousPendingId = readOpaqueId(jar.get(PENDING_COOKIE)?.value);
    const previousProofId = readOpaqueId(jar.get(PROOF_COOKIE)?.value);

    if (previousPendingId) {
        pendingStore.delete(previousPendingId);
    }

    if (previousProofId) {
        proofStore.delete(previousProofId);
    }

    const challengeId = randomUUID();
    pendingStore.set(challengeId, {
        email: normalizeEmail(email),
        sentAt: Date.now(),
        confirmAttempts: 0,
    });

    jar.set(PENDING_COOKIE, challengeId, CHALLENGE_COOKIE_OPTIONS);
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

    const formatError = validateForgotCodeFormat(verificationCode);

    if (formatError) {
        return { ok: false, message: formatError };
    }

    const jar = await cookies();
    const challengeId = readOpaqueId(jar.get(PENDING_COOKIE)?.value);
    const pending = challengeId ? pendingStore.get(challengeId) : undefined;
    const normalized = normalizeEmail(email);

    if (!challengeId || !pending || pending.email !== normalized) {
        return requireVerification("인증번호를 먼저 발송해 주세요.");
    }

    if (Date.now() - pending.sentAt > CODE_TTL_MS) {
        pendingStore.delete(challengeId);
        jar.delete(PENDING_COOKIE);
        return requireVerification("인증번호가 만료되었습니다. 다시 발송해 주세요.");
    }

    // 5회 초과 뒤에는 재발송 전까지 올바른 번호도 거절한다.
    if (pending.confirmAttempts >= FORGOT_CONFIRM_ATTEMPT_LIMIT) {
        return requireVerification(
            "인증 시도 횟수를 초과했습니다. 인증번호를 다시 발송해 주세요.",
        );
    }

    if (!isForgotPrototypeCode(verificationCode)) {
        const nextAttempts = pending.confirmAttempts + 1;
        pendingStore.set(challengeId, {
            ...pending,
            confirmAttempts: nextAttempts,
        });

        if (nextAttempts >= FORGOT_CONFIRM_ATTEMPT_LIMIT) {
            return {
                ok: false,
                message: "인증 시도 횟수를 초과했습니다. 인증번호를 다시 발송해 주세요.",
                requiresVerification: true,
            };
        }

        return {
            ok: false,
            message: `인증번호가 올바르지 않아요. ${FORGOT_CODE_HINT}`,
        };
    }

    const token = randomUUID();
    proofStore.set(token, {
        email: normalized,
        exp: Date.now() + CODE_TTL_MS,
        resetAttempts: 0,
        consumed: false,
    });
    pendingStore.delete(challengeId);

    jar.set(PROOF_COOKIE, token, CHALLENGE_COOKIE_OPTIONS);
    jar.delete(PENDING_COOKIE);

    return { ok: true, verificationToken: token };
}

// 스텁 경로는 항상 모의 결과로 끝낸다.
// 실호출은 회원 서비스가 재설정 전용 증표를 검증·소진할 수 있을 때만 연다.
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

    const jar = await cookies();
    const cookieToken = readOpaqueId(jar.get(PROOF_COOKIE)?.value);
    const proof = cookieToken ? proofStore.get(cookieToken) : undefined;
    const normalized = normalizeEmail(input.email);

    if (!cookieToken || cookieToken !== token || !proof || proof.email !== normalized) {
        return requireVerification("이메일 인증을 완료해 주세요.");
    }

    if (proof.consumed) {
        proofStore.delete(cookieToken);
        jar.delete(PROOF_COOKIE);
        return requireVerification("이메일 인증을 다시 완료해 주세요.");
    }

    if (Date.now() > proof.exp) {
        proofStore.delete(cookieToken);
        jar.delete(PROOF_COOKIE);
        return requireVerification("이메일 인증이 만료되었습니다. 다시 인증해 주세요.");
    }

    if (proof.resetAttempts >= FORGOT_RESET_ATTEMPT_LIMIT) {
        await clearForgotChallengeCookies();
        return requireVerification(
            "비밀번호 변경 시도 횟수를 초과했습니다. 처음부터 다시 시도해 주세요.",
        );
    }

    // 스텁 인증·로컬 증표만으로는 실제 비밀번호를 바꾸지 않는다.
    if (!canCallForgotPasswordResetApi()) {
        proofStore.set(cookieToken, { ...proof, consumed: true });
        await clearForgotChallengeCookies();

        return { ok: true, stubbed: true };
    }

    // TODO(#76): 회원 서비스 재설정 증표를 검증·원자적 소진한 뒤 verificationToken을 본문에 포함한다.
    try {
        const response = await requestUserApiResponse("/api/v1/auth/password/reset", {
            method: "POST",
            body: JSON.stringify({
                email: normalized,
                password: input.password,
                verificationToken: token,
            }),
        });

        if (!response.ok) {
            const nextAttempts = proof.resetAttempts + 1;
            const detail = await readUserApiErrorMessage(response);

            if (nextAttempts >= FORGOT_RESET_ATTEMPT_LIMIT) {
                await clearForgotChallengeCookies();
                return requireVerification(
                    detail ??
                        "비밀번호 변경 시도 횟수를 초과했습니다. 처음부터 다시 시도해 주세요.",
                );
            }

            proofStore.set(cookieToken, { ...proof, resetAttempts: nextAttempts });

            return {
                ok: false,
                message:
                    detail ?? `회원 서비스 응답 ${response.status}. /api/v1/auth/password/reset`,
                requiresVerification: false,
            };
        }

        proofStore.set(cookieToken, { ...proof, consumed: true });
        await clearForgotChallengeCookies();

        return { ok: true };
    } catch (error) {
        const nextAttempts = proof.resetAttempts + 1;

        if (nextAttempts >= FORGOT_RESET_ATTEMPT_LIMIT) {
            await clearForgotChallengeCookies();
            return requireVerification(
                "비밀번호 변경 시도 횟수를 초과했습니다. 처음부터 다시 시도해 주세요.",
            );
        }

        proofStore.set(cookieToken, { ...proof, resetAttempts: nextAttempts });

        return {
            ok: false,
            message:
                error instanceof Error ? error.message : "비밀번호를 변경하지 못했습니다.",
        };
    }
}
