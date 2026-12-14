import "server-only";

import {
    readUserApiErrorMessage,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";
import { toMemberProfileDto } from "@/features/mypage/model/MemberProfile";

export type VerifiedMemberAuthResult =
    | { ok: true; authorization: string; memberId: string }
    | { ok: false; status: 401 | 503; message: string };

// Presigned PUT처럼 Next가 AWS를 직접 호출하기 전에 Gateway·회원 서비스로 토큰을 확인한다.
export async function requireVerifiedMemberAuth(): Promise<VerifiedMemberAuthResult> {
    try {
        const { authorization, memberId } = await requireUserAuth();
        const response = await requestUserApiResponse(`/api/v1/users/${memberId}`, {
            method: "GET",
            headers: {
                Authorization: authorization,
            },
        });

        if (response.status === 401 || response.status === 403) {
            return { ok: false, status: 401, message: "로그인이 필요해요." };
        }

        if (!response.ok) {
            const detail = await readUserApiErrorMessage(response);

            return {
                ok: false,
                status: 503,
                message: detail ?? "로그인 상태를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.",
            };
        }

        const text = await response.text();
        const body = text.trim() === "" ? undefined : (JSON.parse(text) as unknown);
        const profile = toMemberProfileDto(body);

        if (!profile || profile.userId !== memberId) {
            return { ok: false, status: 401, message: "로그인이 필요해요." };
        }

        return { ok: true, authorization, memberId };
    } catch (error) {
        const message = error instanceof Error ? error.message : "";

        if (message.includes("로그인") || message.includes("만료")) {
            return { ok: false, status: 401, message: message || "로그인이 필요해요." };
        }

        return {
            ok: false,
            status: 503,
            message: "로그인 상태를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.",
        };
    }
}
