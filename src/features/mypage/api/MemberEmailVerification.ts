"use server";

import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { getMemberProfile } from "@/features/mypage/api/GetMemberProfile";
import { MEMBER_PROFILE_MISMATCH_MESSAGE } from "@/features/mypage/api/MemberProfileResult";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";
import {
    CODE_TTL_MS,
    validateVerificationCode,
} from "@/features/mypage/model/PasswordForm";

// TODO(#75): 회원 서비스 email purpose(PASSWORD_CHANGE|WITHDRAWAL 등) 확정 후
// POST /api/v1/email/verifications 연동. 명세는 현재 SIGNUP만 확인되어 발명하지 않는다.

export type MemberEmailPurpose = "PASSWORD_CHANGE" | "WITHDRAWAL";

export type MemberEmailActionResult =
    | { ok: true; email?: string; verificationToken?: string }
    | {
          ok: false;
          message: string;
          reason?: "expired" | "member_mismatch";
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
    | { ok: false; message: string; reason?: "expired" | "member_mismatch" }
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

// 로그인 회원 이메일로만 발송 준비를 한다. purpose API는 확정 전이라 외부 호출하지 않는다.
export async function sendMemberEmailCode(input: {
    expectedMemberId: string;
    purpose: MemberEmailPurpose;
}): Promise<MemberEmailActionResult> {
    const auth = await requireAuthedMember(input.expectedMemberId);

    if (!auth.ok) {
        return auth;
    }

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

    // purpose 확정 전: 발송 후 유효 시간 안의 6자리 형식만 통과시킨다.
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
    const expected = input.expectedMemberId.trim();
    const token = input.verificationToken.trim();

    if (expected === "" || token === "") {
        return { ok: false, message: "이메일 인증을 완료해 주세요." };
    }

    const jar = await cookies();
    const proof = readProof(jar.get(PROOF_COOKIE)?.value);

    if (
        !proof ||
        proof.memberId !== expected ||
        proof.purpose !== input.purpose ||
        proof.token !== token
    ) {
        return { ok: false, message: "이메일 인증을 완료해 주세요." };
    }

    if (Date.now() > proof.exp) {
        jar.delete(PROOF_COOKIE);
        return { ok: false, message: "이메일 인증이 만료되었습니다. 다시 인증해 주세요." };
    }

    jar.delete(PROOF_COOKIE);

    return { ok: true };
}
