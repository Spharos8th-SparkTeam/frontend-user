"use server";

import { SignJWT, decodeJwt, jwtVerify } from "jose";
import {
    readAuthAccessToken,
    readAuthMemberSession,
} from "@/features/auth/api/AuthSessionCookie";

export type ChatWebSocketAccessTokenResult =
    | { ok: true; authorization: string; expiresAtMs: number | null }
    | { ok: false; reason: "missing" | "expired" | "invalid" };

// 브라우저에는 장기 Access Token 대신 짧은 WS 티켓만 넘긴다.
const CHAT_WS_TICKET_TTL_SECONDS = 5 * 60;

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

function readJwtSecretKey(): Uint8Array {
    const value = process.env.JWT_SECRET_BASE64?.trim();

    if (!value) {
        throw new Error("JWT_SECRET_BASE64가 없습니다.");
    }

    if (!isStandardBase64(value)) {
        throw new Error("JWT_SECRET_BASE64 형식이 올바르지 않습니다.");
    }

    return new Uint8Array(Buffer.from(value, "base64"));
}

function readJwtIssuer(): string {
    const issuer = process.env.JWT_ISSUER?.trim();

    if (!issuer) {
        throw new Error("JWT_ISSUER가 없습니다.");
    }

    return issuer;
}

function readJwtAudience(): string {
    const audience = process.env.JWT_AUDIENCE?.trim();

    if (!audience) {
        throw new Error("JWT_AUDIENCE가 없습니다.");
    }

    return audience;
}

// HttpOnly Access Token을 검증한 뒤, 동일 회원용 단기 WS 티켓만 브라우저에 넘긴다.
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

    let memberId: string;

    try {
        const { payload } = await jwtVerify(accessToken, readJwtSecretKey(), {
            algorithms: ["HS256"],
            issuer: readJwtIssuer(),
            audience: readJwtAudience(),
            requiredClaims: ["sub", "exp"],
        });
        const sub = payload.sub?.trim() ?? "";

        if (sub === "" || sub !== session.member.memberId) {
            return { ok: false, reason: "invalid" };
        }

        memberId = sub;
    } catch {
        return { ok: false, reason: "expired" };
    }

    try {
        const ticket = await new SignJWT({
            purpose: "chat-ws",
            memberId,
        })
            .setProtectedHeader({ alg: "HS256" })
            .setSubject(memberId)
            .setIssuer(readJwtIssuer())
            .setAudience(readJwtAudience())
            .setJti(crypto.randomUUID())
            .setIssuedAt()
            .setExpirationTime(`${CHAT_WS_TICKET_TTL_SECONDS}s`)
            .sign(readJwtSecretKey());

        return {
            ok: true,
            authorization: `Bearer ${ticket}`,
            expiresAtMs: readExpiresAtMs(ticket),
        };
    } catch {
        return { ok: false, reason: "invalid" };
    }
}
