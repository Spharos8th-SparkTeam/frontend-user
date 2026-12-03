"use server";

// GET /api/v1/users/{userId}. 토큰 sub와 경로 userId가 같을 때만 본인 프로필을 받는다.

import {
    readUserApiErrorMessage,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";
import {
    toMemberProfileDto,
    type MemberProfileDto,
} from "@/features/mypage/model/MemberProfile";

export const MEMBER_PROFILE_MISMATCH_MESSAGE =
    "회원 정보가 바뀌어 요청을 처리하지 못했어요. 다시 시도해 주세요.";

export type GetMemberProfileResult =
    | { ok: true; profile: MemberProfileDto }
    | { ok: false; message: string; reason?: "member_mismatch" };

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

        return { ok: true, profile };
    } catch (error) {
        return {
            ok: false,
            message: error instanceof Error ? error.message : "회원 정보를 불러오지 못했습니다.",
        };
    }
}
