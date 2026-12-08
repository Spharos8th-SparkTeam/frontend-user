"use server";

import { cookies } from "next/headers";
import {
    isRecord,
    requestUserApi,
} from "@/features/auth/api/UserApiClient";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { getMemberProfile } from "@/features/mypage/api/GetMemberProfile";
import { MEMBER_PROFILE_MISMATCH_MESSAGE } from "@/features/mypage/api/MemberProfileResult";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";
import {
    MEMBER_ACCOUNT_ACTIONS_READY,
    MEMBER_EMAIL_VERIFICATION_UNAVAILABLE_MESSAGE,
    MEMBER_PASSWORD_CHANGE_READY,
    type MemberAccountActionFailureReason,
} from "@/features/mypage/model/MemberAccountActions";
import {
    CODE_TTL_MS,
    validateVerificationCode,
} from "@/features/mypage/model/PasswordForm";

// 회원 서비스 purpose: PASSWORD_CHANGE | WITHDRAW.
// FE 화면 용도 WITHDRAWAL은 API 호출 시 WITHDRAW로 매핑한다.
// 서버 발급 verificationToken만 저장·소비하고, FE에서 임의 증표를 만들지 않는다.

export type MemberEmailPurpose = "PASSWORD_CHANGE" | "WITHDRAWAL";

export type MemberEmailActionResult =
    | {
          ok: true;
          email?: string;
          verificationToken?: string;
          expiresAtMs?: number;
      }
    | {
          ok: false;
          message: string;
          reason?: MemberAccountActionFailureReason;
      };

type PendingChallenge = {
    memberId: string;
    purpose: MemberEmailPurpose;
    sentAt: number;
    expiresAtMs?: number;
};

type EmailProof = {
    memberId: string;
    purpose: MemberEmailPurpose;
    token: string;
    exp: number;
};

const PENDING_COOKIE = "respark-email-pending";
const PROOF_COOKIE = "respark-email-proof";

function cookieOptions(maxAgeSeconds: number) {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax" as const,
        path: "/",
        maxAge: Math.max(1, maxAgeSeconds),
    };
}

function isPurpose(value: unknown): value is MemberEmailPurpose {
    return value === "PASSWORD_CHANGE" || value === "WITHDRAWAL";
}

function toApiPurpose(purpose: MemberEmailPurpose): "PASSWORD_CHANGE" | "WITHDRAW" {
    return purpose === "WITHDRAWAL" ? "WITHDRAW" : "PASSWORD_CHANGE";
}

function isMemberEmailPurposeReady(purpose: MemberEmailPurpose): boolean {
    return purpose === "PASSWORD_CHANGE"
        ? MEMBER_PASSWORD_CHANGE_READY
        : MEMBER_ACCOUNT_ACTIONS_READY;
}

function parseExpiresAtMs(value: unknown): number | undefined {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }

    if (typeof value !== "string" || value.trim() === "") {
        return undefined;
    }

    const parsed = Date.parse(value);

    return Number.isNaN(parsed) ? undefined : parsed;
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
            typeof (parsed as PendingChallenge).memberId !== "string" ||
            !isPurpose((parsed as PendingChallenge).purpose) ||
            typeof (parsed as PendingChallenge).sentAt !== "number"
        ) {
            return undefined;
        }

        const expiresAtMs = parseExpiresAtMs((parsed as PendingChallenge).expiresAtMs);

        return {
            memberId: (parsed as PendingChallenge).memberId,
            purpose: (parsed as PendingChallenge).purpose,
            sentAt: (parsed as PendingChallenge).sentAt,
            ...(expiresAtMs !== undefined ? { expiresAtMs } : {}),
        };
    } catch {
        return undefined;
    }
}

function readProof(raw: string | undefined): EmailProof | undefined {
    if (!raw) {
        return undefined;
    }

    try {
        const parsed = JSON.parse(raw) as unknown;

        if (
            !parsed ||
            typeof parsed !== "object" ||
            typeof (parsed as EmailProof).memberId !== "string" ||
            !isPurpose((parsed as EmailProof).purpose) ||
            typeof (parsed as EmailProof).token !== "string" ||
            typeof (parsed as EmailProof).exp !== "number"
        ) {
            return undefined;
        }

        return parsed as EmailProof;
    } catch {
        return undefined;
    }
}

async function requireAuthedMember(expectedMemberId: string): Promise<
    | { ok: true; memberId: string; email: string }
    | {
          ok: false;
          message: string;
          reason?: MemberAccountActionFailureReason;
      }
> {
    try {
        const { memberId } = await requireUserAuth();
        const expected = expectedMemberId.trim();

        if (expected === "" || expected !== memberId) {
            return {
                ok: false,
                reason: "member_mismatch",
                message: MEMBER_PROFILE_MISMATCH_MESSAGE,
            };
        }

        const profileResult = await getMemberProfile(memberId);

        if (!profileResult.ok) {
            return {
                ok: false,
                reason: profileResult.reason,
                message: profileResult.message,
            };
        }

        return { ok: true, memberId, email: profileResult.profile.email };
    } catch (error) {
        const message =
            error instanceof Error ? error.message : "로그인이 필요합니다.";

        if (message === AUTH_SESSION_EXPIRED_MESSAGE || message === "로그인이 필요합니다.") {
            return {
                ok: false,
                reason: "expired",
                message:
                    message === AUTH_SESSION_EXPIRED_MESSAGE
                        ? AUTH_SESSION_EXPIRED_MESSAGE
                        : "로그인이 필요합니다.",
            };
        }

        return { ok: false, message };
    }
}

export async function clearMemberEmailChallengeCookies(): Promise<void> {
    const jar = await cookies();

    jar.delete(PENDING_COOKIE);
    jar.delete(PROOF_COOKIE);
}

export async function sendMemberEmailCode(input: {
    expectedMemberId: string;
    purpose: MemberEmailPurpose;
}): Promise<MemberEmailActionResult> {
    if (!isMemberEmailPurposeReady(input.purpose)) {
        return { ok: false, message: MEMBER_EMAIL_VERIFICATION_UNAVAILABLE_MESSAGE };
    }

    const auth = await requireAuthedMember(input.expectedMemberId);

    if (!auth.ok) {
        return auth;
    }

    try {
        // verificationCode 없이 보내야 발송(201)이다.
        const body = await requestUserApi("/api/v1/email/verifications", {
            method: "POST",
            body: JSON.stringify({
                email: auth.email,
                purpose: toApiPurpose(input.purpose),
            }),
        });

        const expiresAtMs =
            isRecord(body) ? parseExpiresAtMs(body.expiresAt) : undefined;
        const sentAt = Date.now();
        const jar = await cookies();
        const pending: PendingChallenge = {
            memberId: auth.memberId,
            purpose: input.purpose,
            sentAt,
            ...(expiresAtMs !== undefined ? { expiresAtMs } : {}),
        };
        const maxAgeSeconds = Math.floor(
            ((expiresAtMs ?? sentAt + CODE_TTL_MS) - sentAt) / 1000,
        );

        jar.set(PENDING_COOKIE, JSON.stringify(pending), cookieOptions(maxAgeSeconds));
        jar.delete(PROOF_COOKIE);

        return {
            ok: true,
            email: auth.email,
            ...(expiresAtMs !== undefined ? { expiresAtMs } : {}),
        };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "인증번호를 발송하지 못했습니다.",
        };
    }
}

export async function confirmMemberEmailCode(input: {
    expectedMemberId: string;
    purpose: MemberEmailPurpose;
    verificationCode: string;
}): Promise<MemberEmailActionResult> {
    if (!isMemberEmailPurposeReady(input.purpose)) {
        return { ok: false, message: MEMBER_EMAIL_VERIFICATION_UNAVAILABLE_MESSAGE };
    }

    const auth = await requireAuthedMember(input.expectedMemberId);

    if (!auth.ok) {
        return auth;
    }

    const codeError = validateVerificationCode(input.verificationCode);

    if (codeError) {
        return { ok: false, message: codeError };
    }

    const jar = await cookies();
    const pending = readPending(jar.get(PENDING_COOKIE)?.value);

    if (!pending || pending.memberId !== auth.memberId || pending.purpose !== input.purpose) {
        return { ok: false, message: "인증번호를 먼저 발송해 주세요." };
    }

    const pendingDeadline = pending.expiresAtMs ?? pending.sentAt + CODE_TTL_MS;

    if (Date.now() > pendingDeadline) {
        jar.delete(PENDING_COOKIE);
        return { ok: false, message: "인증번호가 만료되었습니다. 다시 발송해 주세요." };
    }

    try {
        // 회원 서비스가 발송 코드를 검증하고 일회용 verificationToken을 준다.
        const body = await requestUserApi("/api/v1/email/verifications", {
            method: "POST",
            body: JSON.stringify({
                email: auth.email,
                purpose: toApiPurpose(input.purpose),
                verificationCode: input.verificationCode.trim(),
            }),
        });

        if (
            !isRecord(body) ||
            typeof body.verificationToken !== "string" ||
            body.verificationToken.trim() === ""
        ) {
            return { ok: false, message: "이메일 인증 응답에 증표가 없습니다." };
        }

        const token = body.verificationToken.trim();
        const expiresAtMs = parseExpiresAtMs(body.expiresAt) ?? Date.now() + CODE_TTL_MS;
        const proof: EmailProof = {
            memberId: auth.memberId,
            purpose: input.purpose,
            token,
            exp: expiresAtMs,
        };
        const maxAgeSeconds = Math.floor((expiresAtMs - Date.now()) / 1000);

        jar.set(PROOF_COOKIE, JSON.stringify(proof), cookieOptions(maxAgeSeconds));
        jar.delete(PENDING_COOKIE);

        return {
            ok: true,
            email: auth.email,
            verificationToken: token,
            expiresAtMs,
        };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "이메일 인증에 실패했습니다.",
        };
    }
}

// 비밀번호 변경·탈퇴 직전에 FE 보관 증표를 회원·용도·토큰 일치로 1회 소모한다.
// 계정 변경 API에도 같은 verificationToken을 넘겨 서버에서 소비하도록 연결한다.
export async function consumeMemberEmailProof(input: {
    expectedMemberId: string;
    purpose: MemberEmailPurpose;
    verificationToken: string;
}): Promise<MemberEmailActionResult> {
    if (!isMemberEmailPurposeReady(input.purpose)) {
        return {
            ok: false,
            reason: "requires_reauth",
            message: MEMBER_EMAIL_VERIFICATION_UNAVAILABLE_MESSAGE,
        };
    }

    const expected = input.expectedMemberId.trim();
    const token = input.verificationToken.trim();

    if (expected === "" || token === "") {
        return {
            ok: false,
            reason: "requires_reauth",
            message: "이메일 인증을 완료해 주세요.",
        };
    }

    const jar = await cookies();
    const proof = readProof(jar.get(PROOF_COOKIE)?.value);

    if (
        !proof ||
        proof.memberId !== expected ||
        proof.purpose !== input.purpose ||
        proof.token !== token
    ) {
        return {
            ok: false,
            reason: "requires_reauth",
            message: "이메일 인증을 완료해 주세요.",
        };
    }

    // 만료는 서버가 준 expiresAt을 기준으로 본다.
    if (Date.now() > proof.exp) {
        jar.delete(PROOF_COOKIE);
        return {
            ok: false,
            reason: "requires_reauth",
            message: "이메일 인증이 만료되었습니다. 다시 인증해 주세요.",
        };
    }

    jar.delete(PROOF_COOKIE);

    return { ok: true, expiresAtMs: proof.exp };
}
