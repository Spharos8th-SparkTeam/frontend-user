"use server";

import { clearAuthSession } from "@/features/auth/api/AuthSessionCookie";
import {
    readUserApiErrorMessage,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import {
    clearMemberEmailChallengeCookies,
    consumeMemberEmailProof,
} from "@/features/mypage/api/MemberEmailVerification";
import { MEMBER_PROFILE_MISMATCH_MESSAGE } from "@/features/mypage/api/MemberProfileResult";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";
import {
    MEMBER_ACCOUNT_ACTIONS_READY,
    MEMBER_ACCOUNT_ACTIONS_UNAVAILABLE_MESSAGE,
    type MemberAccountActionFailureReason,
} from "@/features/mypage/model/MemberAccountActions";

export type WithdrawMemberResult =
    | { ok: true }
    | {
          ok: false;
          message: string;
          reason?: MemberAccountActionFailureReason;
      };

// DELETE /api/v1/users/{userId}. 본문은 currentPassword + WITHDRAW verificationToken.
export async function withdrawMember(input: {
    expectedMemberId: string;
    password: string;
    verificationToken: string;
}): Promise<WithdrawMemberResult> {
    if (!MEMBER_ACCOUNT_ACTIONS_READY) {
        return { ok: false, message: MEMBER_ACCOUNT_ACTIONS_UNAVAILABLE_MESSAGE };
    }

    if (input.password === "") {
        return { ok: false, message: "현재 비밀번호를 입력해 주세요." };
    }

    const token = input.verificationToken.trim();

    if (token === "") {
        return {
            ok: false,
            reason: "requires_reauth",
            message: "이메일 인증을 완료해 주세요.",
        };
    }

    try {
        const { authorization, memberId } = await requireUserAuth();
        const expected = input.expectedMemberId.trim();

        if (expected === "" || expected !== memberId) {
            return {
                ok: false,
                reason: "member_mismatch",
                message: MEMBER_PROFILE_MISMATCH_MESSAGE,
            };
        }

        const proof = await consumeMemberEmailProof({
            expectedMemberId: memberId,
            purpose: "WITHDRAWAL",
            verificationToken: token,
        });

        if (!proof.ok) {
            return {
                ok: false,
                reason: proof.reason ?? "requires_reauth",
                message: proof.message,
            };
        }

        // 현재 비밀번호 검증은 회원 서비스 DELETE가 수행한다. 별도 login 호출은 하지 않는다.
        const response = await requestUserApiResponse(`/api/v1/users/${memberId}`, {
            method: "DELETE",
            headers: {
                Authorization: authorization,
            },
            body: JSON.stringify({
                currentPassword: input.password,
                verificationToken: token,
            }),
        });

        if (!response.ok) {
            const detail = await readUserApiErrorMessage(response);

            // FE 증표는 이미 소모됐으므로 화면에서 재인증하도록 알린다.
            // 틀린 비밀번호(401/4100)면 서버 증표는 남을 수 있어 재인증을 유도한다.
            return {
                ok: false,
                reason: "requires_reauth",
                message: detail ?? `회원 서비스 응답 ${response.status}. /api/v1/users/{userId}`,
            };
        }

        await clearMemberEmailChallengeCookies();
        await clearAuthSession();

        return { ok: true };
    } catch (error) {
        const message = error instanceof Error ? error.message : "회원 탈퇴를 완료하지 못했습니다.";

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

        return { ok: false, reason: "requires_reauth", message };
    }
}
