"use server";

import { decodeJwt, jwtVerify } from "jose";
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

function isStandardBase64(value: string): boolean {
    if (value.length === 0 || /\s/.test(value)) {
        return false;
    }

    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
        return false;
    }

    if (value.includes("=")) {
        return value.length % 4 === 0;
    }

    return value.length % 4 !== 1;
}

function decodeHs256Secret(value: string, envName: string): Uint8Array {
    if (!isStandardBase64(value)) {
        throw new Error(`${envName} 형식이 올바르지 않습니다.`);
    }

    return new Uint8Array(Buffer.from(value, "base64"));
}

// backend-chat AccessTokenVerifier와 같은 키·iss·aud로 검증한다.
function readAccessTokenSecretKey(): Uint8Array {
    const value = process.env.JWT_SECRET_BASE64?.trim();

    if (!value) {
        throw new Error("JWT_SECRET_BASE64가 없습니다.");
    }

    return decodeHs256Secret(value, "JWT_SECRET_BASE64");
}

function readAccessTokenIssuer(): string {
    const issuer = process.env.JWT_ISSUER?.trim();

    if (!issuer) {
        throw new Error("JWT_ISSUER가 없습니다.");
    }

    return issuer;
}

function readAccessTokenAudience(): string {
    const audience = process.env.JWT_AUDIENCE?.trim();

    if (!audience) {
        throw new Error("JWT_AUDIENCE가 없습니다.");
    }

    return audience;
}

// backend-chat #26: CONNECT Authorization에는 회원 Access Token이 필요하다.
// 별도 CHAT_WS_JWT_* 단기 티켓은 키가 달라 CONNECT가 실패한다.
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

    try {
        const { payload } = await jwtVerify(accessToken, readAccessTokenSecretKey(), {
            algorithms: ["HS256"],
            issuer: readAccessTokenIssuer(),
            audience: readAccessTokenAudience(),
            requiredClaims: ["sub", "exp"],
        });
        const sub = payload.sub?.trim() ?? "";

        if (sub === "" || sub !== session.memberId) {
            return { ok: false, reason: "invalid" };
        }

        return {
            ok: true,
            authorization: `Bearer ${accessToken}`,
            expiresAtMs:
                typeof payload.exp === "number" ? payload.exp * 1000 : readExpiresAtMs(accessToken),
        };
    } catch {
        return { ok: false, reason: "expired" };
    }
}
