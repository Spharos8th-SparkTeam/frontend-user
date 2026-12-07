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

// 브라우저 WebSocket은 HttpOnly 쿠키를 직접 읽지 못하므로, 서버에서 Access Token을 넘긴다.
export async function readChatWebSocketAccessToken(): Promise<ChatWebSocketAccessTokenResult> {
    const session = await readAuthMemberSession();

    if (!session.ok) {
        return { ok: false, reason: session.reason };
    }

    const authorization = await readAuthAccessToken();

    if (!authorization) {
        return { ok: false, reason: "missing" };
    }

    const token = readBearerToken(authorization);

    if (!token) {
        return { ok: false, reason: "invalid" };
    }

    return {
        ok: true,
        authorization,
        expiresAtMs: readExpiresAtMs(token),
    };
}
