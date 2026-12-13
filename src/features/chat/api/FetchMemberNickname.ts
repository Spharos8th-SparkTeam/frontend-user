import "server-only";

import { isRecord, readUserApiUrl } from "@/features/auth/api/UserApiClient";
import { readAuthAccessToken } from "@/features/auth/api/AuthSessionCookie";
import {
    readCachedChatPeerNickname,
    writeCachedChatPeerNickname,
} from "@/features/chat/api/ChatPeerNicknameStore";
import { readSellerPublicProfile } from "@/features/product/api/SellerPublicProfileStore";

const NICKNAME_LOOKUP_TIMEOUT_MS = 5_000;

function readNicknameFromPublicProfile(body: unknown): string | undefined {
    if (!isRecord(body)) {
        return undefined;
    }

    const nickname =
        typeof body.nickname === "string" && body.nickname.trim() !== ""
            ? body.nickname.trim()
            : undefined;

    return nickname;
}

// 상대 닉네임은 회원 공개 프로필만 쓴다. 상대 주체 JWT는 발급하지 않는다.
async function fetchNicknameFromPublicProfile(memberId: string): Promise<string | undefined> {
    let userApiUrl: string;

    try {
        userApiUrl = readUserApiUrl();
    } catch {
        return undefined;
    }

    const authorization = await readAuthAccessToken();
    const headers: Record<string, string> = {
        Accept: "application/json",
    };

    // Gateway는 /api/v1/users/** 에 Access Token을 요구한다. 없으면 조회를 건너뛴다.
    if (authorization) {
        headers.Authorization = authorization;
    }

    try {
        const response = await fetch(
            `${userApiUrl}/api/v1/users/${encodeURIComponent(memberId)}/public-profile`,
            {
                method: "GET",
                headers,
                cache: "no-store",
                signal: AbortSignal.timeout(NICKNAME_LOOKUP_TIMEOUT_MS),
            },
        );

        if (!response.ok) {
            return undefined;
        }

        const text = await response.text();
        const body = text.trim() === "" ? undefined : (JSON.parse(text) as unknown);

        return readNicknameFromPublicProfile(body);
    } catch {
        return undefined;
    }
}

export async function resolveMemberNickname(memberId: string): Promise<string | undefined> {
    const id = memberId.trim();

    if (!id) {
        return undefined;
    }

    const cached = readCachedChatPeerNickname(id);

    if (cached) {
        return cached;
    }

    const fromPublicProfile = await fetchNicknameFromPublicProfile(id);

    if (fromPublicProfile) {
        writeCachedChatPeerNickname(id, fromPublicProfile);
        return fromPublicProfile;
    }

    const publicName = readSellerPublicProfile(id)?.name?.trim();

    return publicName || undefined;
}
