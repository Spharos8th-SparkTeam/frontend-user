"use server";

// GET /api/v1/users/{userId}. 토큰 sub와 경로 userId가 같을 때만 본인 프로필을 받는다.

import {
    readUserApiErrorMessage,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import {
    MEMBER_PROFILE_MISMATCH_MESSAGE,
    type GetMemberProfileResult,
} from "@/features/mypage/api/MemberProfileResult";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";
import { resolveMemberProfileImageUrl } from "@/features/mypage/api/ResolveMemberProfileImageUrl";
import { toMemberProfileDto } from "@/features/mypage/model/MemberProfile";

export async function getMemberProfile(
    expectedMemberId: string,
): Promise<GetMemberProfileResult> {
    try {
        const { authorization, memberId } = await requireUserAuth();
        const expected = expectedMemberId.trim();

        if (expected === "" || expected !== memberId) {
            return {
                ok: false,
                reason: "member_mismatch",
                message: MEMBER_PROFILE_MISMATCH_MESSAGE,
            };
        }

        const response = await requestUserApiResponse(`/api/v1/users/${memberId}`, {
            method: "GET",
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

        const text = await response.text();
        const body = text.trim() === "" ? undefined : (JSON.parse(text) as unknown);
        const profile = toMemberProfileDto(body);

        if (!profile) {
            return { ok: false, message: "회원 조회 응답 형식이 다릅니다." };
        }

        if (profile.userId !== expected) {
            return {
                ok: false,
                reason: "member_mismatch",
                message: MEMBER_PROFILE_MISMATCH_MESSAGE,
            };
        }

        return {
            ok: true,
            profile,
            // private 버킷이면 Presigned GET으로 브라우저 표시 URL을 만든다.
            imageUrl: await resolveMemberProfileImageUrl(profile.profileImageKey),
        };
    } catch (error) {
        return {
            ok: false,
            message: error instanceof Error ? error.message : "회원 정보를 불러오지 못했습니다.",
        };
    }
}
