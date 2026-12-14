"use server";

import { decodeJwt } from "jose";
import {
    readAuthAccessToken,
    readAuthMemberSession,
} from "@/features/auth/api/AuthSessionCookie";

export type ChatWebSocketAccessTokenResult =
    | { ok: true; authorization: string; expiresAtMs: number | null }
    | { ok: false; reason: "missing" | "expired" | "invalid" };

function readBearerToken(authorization: string): string | undefined {
    const trimmed = authorization.trim();

    if (!trimmed.toLowerCase().startsWith("bearer ")) {
        return undefined;
    }

    const token = trimmed.slice("Bearer ".length).trim();

    return token === "" ? undefined : token;
}

function readExpiresAtMs(token: string): number | null {
    try {
        const payload = decodeJwt(token);
        return typeof payload.exp === "number" ? payload.exp * 1000 : null;
    } catch {
        return null;
    }
}

// backend-chat #26: CONNECT Authorization에는 회원 Access Token이 필요하다.
// FE는 서명을 검증하지 않고 opaque 토큰을 전달한다. CONNECT 검증은 Gateway·채팅 서비스가 한다.
export async function readChatWebSocketAccessToken(): Promise<ChatWebSocketAccessTokenResult> {
    const session = await readAuthMemberSession();

    if (!session.ok) {
        return { ok: false, reason: session.reason };
    }

    const authorization = await readAuthAccessToken();

    if (!authorization) {
        return { ok: false, reason: "missing" };
    }

    const accessToken = readBearerToken(authorization);

    if (!accessToken) {
        return { ok: false, reason: "invalid" };
    }

    const expiresAtMs = readExpiresAtMs(accessToken);

    if (expiresAtMs !== null && expiresAtMs <= Date.now()) {
        return { ok: false, reason: "expired" };
    }

    return {
        ok: true,
        authorization: `Bearer ${accessToken}`,
        expiresAtMs,
    };
}
