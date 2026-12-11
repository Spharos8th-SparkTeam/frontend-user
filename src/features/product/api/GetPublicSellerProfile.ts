// GET /api/v1/users/{userId}/public-profile
// 로그인 없이 ACTIVE 회원의 nickname·profileImageKey만 조회한다. 본인 프로필 API와 별개다.

import {
    readUserApiErrorMessage,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import { toDisplayProfileImageUrl } from "@/features/mypage/model/MemberProfileEdit";

export type PublicSellerProfile = {
    userId: string;
    nickname: string;
    profileImageKey?: string;
    imageUrl?: string;
};

export type PublicSellerProfileResult =
    | { ok: true; profile: PublicSellerProfile }
    | { ok: false; reason: "not_found" | "unavailable" | "invalid"; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

// 본인 프로필과 같이 http(s)·data URL만 표시한다. "string" 같은 플레이스홀더는 버린다.
function resolveProfileImageUrl(profileImageKey: string | undefined): string | undefined {
    return toDisplayProfileImageUrl(profileImageKey);
}

function parsePublicSellerProfile(value: unknown): PublicSellerProfile | undefined {
    if (!isRecord(value)) {
        return undefined;
    }

    const data = isRecord(value.data) ? value.data : value;
    const userId =
        typeof data.userId === "string" && data.userId.trim() !== ""
            ? data.userId.trim()
            : undefined;
    const nickname =
        typeof data.nickname === "string" && data.nickname.trim() !== ""
            ? data.nickname.trim()
            : undefined;

    if (!userId || !nickname) {
        return undefined;
    }

    const profileImageKey =
        typeof data.profileImageKey === "string" && data.profileImageKey.trim() !== ""
            ? data.profileImageKey.trim()
            : undefined;

    return {
        userId,
        nickname,
        profileImageKey,
        imageUrl: resolveProfileImageUrl(profileImageKey),
    };
}

// 서버·Route Handler에서 호출. Authorization 헤더는 보내지 않는다.
export async function fetchPublicSellerProfile(
    userId: string,
): Promise<PublicSellerProfileResult> {
    const trimmed = userId.trim();

    if (!trimmed || !isUuid(trimmed)) {
        return {
            ok: false,
            reason: "invalid",
            message: "회원 UUID 형식이 올바르지 않아요.",
        };
    }

    try {
        const response = await requestUserApiResponse(
            `/api/v1/users/${encodeURIComponent(trimmed)}/public-profile`,
            {
                method: "GET",
            },
        );

        if (response.status === 404) {
            return {
                ok: false,
                reason: "not_found",
                message:
                    (await readUserApiErrorMessage(response)) ??
                    "회원 정보를 찾을 수 없습니다.",
            };
        }

        if (!response.ok) {
            return {
                ok: false,
                reason: "unavailable",
                message:
                    (await readUserApiErrorMessage(response)) ??
                    `회원 서비스 응답 ${response.status}. /api/v1/users/{userId}/public-profile`,
            };
        }

        const text = await response.text();
        const body = text.trim() === "" ? undefined : (JSON.parse(text) as unknown);
        const profile = parsePublicSellerProfile(body);

        if (!profile) {
            return {
                ok: false,
                reason: "unavailable",
                message: "공개 프로필 응답 형식이 다릅니다.",
            };
        }

        return { ok: true, profile };
    } catch (error) {
        return {
            ok: false,
            reason: "unavailable",
            message:
                error instanceof Error
                    ? error.message
                    : "공개 프로필을 불러오지 못했어요.",
        };
    }
}
