"use server";

import {
    readUserApiErrorMessage,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { consumeMemberEmailProof } from "@/features/mypage/api/MemberEmailVerification";
import { MEMBER_PROFILE_MISMATCH_MESSAGE } from "@/features/mypage/api/MemberProfileResult";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";
import {
    MEMBER_ACCOUNT_ACTIONS_READY,
    MEMBER_ACCOUNT_ACTIONS_UNAVAILABLE_MESSAGE,
    type MemberAccountActionFailureReason,
} from "@/features/mypage/model/MemberAccountActions";
import { validatePasswordInput } from "@/features/mypage/model/PasswordForm";

export type ChangePasswordResult =
    | { ok: true }
    | {
          ok: false;
          message: string;
          reason?: MemberAccountActionFailureReason;
      };

// PATCH /api/v1/auth/password. 이메일 증표는 서버에서 소모한 뒤에만 변경한다.
export async function changeMemberPassword(input: {
    expectedMemberId: string;
    currentPassword: string;
    password: string;
    verificationToken: string;
}): Promise<ChangePasswordResult> {
    // stub 204는 비밀번호를 저장하지 않으므로 성공으로 처리하지 않는다.
    if (!MEMBER_ACCOUNT_ACTIONS_READY) {
        return { ok: false, message: MEMBER_ACCOUNT_ACTIONS_UNAVAILABLE_MESSAGE };
    }

    if (input.currentPassword === "") {
        return { ok: false, message: "현재 비밀번호를 입력해 주세요." };
    }

    const passwordError = validatePasswordInput(input.password);

    if (passwordError) {
        return { ok: false, message: passwordError };
    }

    if (input.currentPassword === input.password) {
        return { ok: false, message: "새 비밀번호는 현재 비밀번호와 달라야 해요." };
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
            purpose: "PASSWORD_CHANGE",
            verificationToken: input.verificationToken,
        });

        if (!proof.ok) {
            return {
                ok: false,
                reason: proof.reason ?? "requires_reauth",
                message: proof.message,
            };
        }

        // verificationToken은 이메일 확인 응답 값을 그대로 넘겨 서버에서 1회 소비한다.
        const response = await requestUserApiResponse("/api/v1/auth/password", {
            method: "PATCH",
            headers: {
                Authorization: authorization,
            },
            body: JSON.stringify({
                currentPassword: input.currentPassword,
                password: input.password,
                verificationToken: input.verificationToken.trim(),
            }),
        });

        if (!response.ok) {
            const detail = await readUserApiErrorMessage(response);

            // 증표는 이미 소모됐으므로 화면에서 재인증하도록 알린다.
            return {
                ok: false,
                reason: "requires_reauth",
                message: detail ?? `회원 서비스 응답 ${response.status}. /api/v1/auth/password`,
            };
        }

        return { ok: true };
    } catch (error) {
        const message =
            error instanceof Error ? error.message : "비밀번호를 변경하지 못했습니다.";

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
