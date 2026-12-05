"use server";

import { clearAuthSession } from "@/features/auth/api/AuthSessionCookie";
import {
    readUserApiErrorMessage,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { clearMemberEmailChallengeCookies, consumeMemberEmailProof } from "@/features/mypage/api/MemberEmailVerification";
import { getMemberProfile } from "@/features/mypage/api/GetMemberProfile";
import { MEMBER_PROFILE_MISMATCH_MESSAGE } from "@/features/mypage/api/MemberProfileResult";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";

export type WithdrawMemberResult =
    | { ok: true }
    | { ok: false; message: string; reason?: "expired" | "member_mismatch" };

// DELETE /api/v1/users/{userId}. 명세에 없는 본문은 보내지 않는다.
// 비밀번호는 로그인 API로만 확인하고, 이메일 증표는 서버에서 소모한다.
export async function withdrawMember(input: {
    expectedMemberId: string;
    password: string;
    verificationToken: string;
}): Promise<WithdrawMemberResult> {
    if (input.password === "") {
        return { ok: false, message: "현재 비밀번호를 입력해 주세요." };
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

        const profileResult = await getMemberProfile(memberId);

        if (!profileResult.ok) {
            return {
                ok: false,
                reason: profileResult.reason,
                message: profileResult.message,
            };
        }

        // 명세에 탈퇴 비밀번호 필드가 없어, 로그인으로 현재 비밀번호만 검증한다.
        const loginResponse = await requestUserApiResponse("/api/v1/auth/login", {
            method: "POST",
            body: JSON.stringify({
                email: profileResult.profile.email,
                password: input.password,
            }),
        });

        if (!loginResponse.ok) {
            const detail = await readUserApiErrorMessage(loginResponse);

            return {
                ok: false,
                message: detail ?? "현재 비밀번호가 올바르지 않아요.",
            };
        }

        const proof = await consumeMemberEmailProof({
            expectedMemberId: memberId,
            purpose: "WITHDRAWAL",
            verificationToken: input.verificationToken,
        });

        if (!proof.ok) {
            return {
                ok: false,
                reason: proof.reason,
                message: proof.message,
            };
        }

        const response = await requestUserApiResponse(`/api/v1/users/${memberId}`, {
            method: "DELETE",
            headers: {
                Authorization: authorization,
            },
        });

        if (!response.ok) {
            const detail = await readUserApiErrorMessage(response);

            return {
                ok: false,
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

        return { ok: false, message };
    }
}
