"use server";

import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { getMemberProfile } from "@/features/mypage/api/GetMemberProfile";
import { MEMBER_PROFILE_MISMATCH_MESSAGE } from "@/features/mypage/api/MemberProfileResult";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";
import {
    MEMBER_ACCOUNT_ACTIONS_READY,
    MEMBER_EMAIL_VERIFICATION_UNAVAILABLE_MESSAGE,
    type MemberAccountActionFailureReason,
} from "@/features/mypage/model/MemberAccountActions";
import {
    CODE_TTL_MS,
    validateVerificationCode,
} from "@/features/mypage/model/PasswordForm";

// TODO(#75): 회원 서비스 email purpose(PASSWORD_CHANGE|WITHDRAWAL 등) 확정 후
// POST /api/v1/email/verifications 연동. 명세는 현재 SIGNUP만 확인되어 발명하지 않는다.
// 서버 발급 증표 검증·원자적 1회 소비 API가 준비되면 MEMBER_ACCOUNT_ACTIONS_READY를 켠다.

export type MemberEmailPurpose = "PASSWORD_CHANGE" | "WITHDRAWAL";

export type MemberEmailActionResult =
    | { ok: true; email?: string; verificationToken?: string }
    | {
          ok: false;
          message: string;
          reason?: MemberAccountActionFailureReason;
      };

type PendingChallenge = {
    memberId: string;
    purpose: MemberEmailPurpose;
    sentAt: number;
};

type EmailProof = {
    memberId: string;
    purpose: MemberEmailPurpose;
    token: string;
    exp: number;
};

const PENDING_COOKIE = "respark-email-pending";
const PROOF_COOKIE = "respark-email-proof";

const CHALLENGE_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.floor(CODE_TTL_MS / 1000),
};

function isPurpose(value: unknown): value is MemberEmailPurpose {
    return value === "PASSWORD_CHANGE" || value === "WITHDRAWAL";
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

        return parsed as PendingChallenge;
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
    // 용도별 발송 API가 없어 대기 쿠키만 남기지 않는다.
    if (!MEMBER_ACCOUNT_ACTIONS_READY) {
        return { ok: false, message: MEMBER_EMAIL_VERIFICATION_UNAVAILABLE_MESSAGE };
    }

    const auth = await requireAuthedMember(input.expectedMemberId);

    if (!auth.ok) {
        return auth;
    }

    // TODO(#75): POST /api/v1/email/verifications 에 purpose를 넣어 실제 발송한다.
    const jar = await cookies();
    const pending: PendingChallenge = {
        memberId: auth.memberId,
        purpose: input.purpose,
        sentAt: Date.now(),
    };

    jar.set(PENDING_COOKIE, JSON.stringify(pending), CHALLENGE_COOKIE_OPTIONS);
    jar.delete(PROOF_COOKIE);

    return { ok: true, email: auth.email };
}

export async function confirmMemberEmailCode(input: {
    expectedMemberId: string;
    purpose: MemberEmailPurpose;
    verificationCode: string;
}): Promise<MemberEmailActionResult> {
    // 실제 발송 코드를 검증하기 전에는 증표를 발급하지 않는다.
    if (!MEMBER_ACCOUNT_ACTIONS_READY) {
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

    if (Date.now() - pending.sentAt > CODE_TTL_MS) {
        jar.delete(PENDING_COOKIE);
        return { ok: false, message: "인증번호가 만료되었습니다. 다시 발송해 주세요." };
    }

    // TODO(#75): 회원 서비스 확인 API로 발송 코드를 검증하고, 서버 발급 증표만 저장한다.
    const token = randomUUID();
    const proof: EmailProof = {
        memberId: auth.memberId,
        purpose: input.purpose,
        token,
        exp: Date.now() + CODE_TTL_MS,
    };

    jar.set(PROOF_COOKIE, JSON.stringify(proof), CHALLENGE_COOKIE_OPTIONS);
    jar.delete(PENDING_COOKIE);

    return { ok: true, email: auth.email, verificationToken: token };
}

// 비밀번호 변경·탈퇴 직전에 이메일 증표를 소모한다.
export async function consumeMemberEmailProof(input: {
    expectedMemberId: string;
    purpose: MemberEmailPurpose;
    verificationToken: string;
}): Promise<MemberEmailActionResult> {
    // 쿠키 JSON만으로는 서버 발급·미사용을 보장할 수 없어 연동 전에는 소비를 막는다.
    if (!MEMBER_ACCOUNT_ACTIONS_READY) {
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

    // TODO(#75): 회원·용도·만료가 연결된 서버 증표를 검증하고 사용 여부를 원자적으로 갱신한다.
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

    if (Date.now() > proof.exp) {
        jar.delete(PROOF_COOKIE);
        return {
            ok: false,
            reason: "requires_reauth",
            message: "이메일 인증이 만료되었습니다. 다시 인증해 주세요.",
        };
    }

    jar.delete(PROOF_COOKIE);

    return { ok: true };
}
