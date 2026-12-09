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
const CHAT_WS_TICKET_PURPOSE = "chat-ws";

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

// 회원 Access Token 검증용. Gateway 일반 API와 같은 키·iss·aud다.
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

// WS 티켓 전용. Access Token과 키·iss·aud를 분리해 일반 회원 API에 쓰이지 않게 한다.
function readChatWsTicketSecretKey(): Uint8Array {
    const value = process.env.CHAT_WS_JWT_SECRET_BASE64?.trim();

    if (!value) {
        throw new Error("CHAT_WS_JWT_SECRET_BASE64가 없습니다.");
    }

    return decodeHs256Secret(value, "CHAT_WS_JWT_SECRET_BASE64");
}

function readChatWsTicketIssuer(): string {
    const issuer = process.env.CHAT_WS_JWT_ISSUER?.trim();

    if (!issuer) {
        throw new Error("CHAT_WS_JWT_ISSUER가 없습니다.");
    }

    return issuer;
}

function readChatWsTicketAudience(): string {
    const audience = process.env.CHAT_WS_JWT_AUDIENCE?.trim();

    if (!audience) {
        throw new Error("CHAT_WS_JWT_AUDIENCE가 없습니다.");
    }

    return audience;
}

function resolveTicketExpirationSeconds(accessTokenExpiresAtMs: number | null): number {
    const maxTtlSeconds = CHAT_WS_TICKET_TTL_SECONDS;

    if (accessTokenExpiresAtMs === null) {
        return maxTtlSeconds;
    }

    const remainingSeconds = Math.floor((accessTokenExpiresAtMs - Date.now()) / 1000);

    if (remainingSeconds <= 0) {
        return 0;
    }

    return Math.min(maxTtlSeconds, remainingSeconds);
}

// HttpOnly Access Token을 검증한 뒤, WS 전용 키로 서명한 단기 티켓만 브라우저에 넘긴다.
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
    let accessTokenExpiresAtMs: number | null;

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

        memberId = sub;
        accessTokenExpiresAtMs =
            typeof payload.exp === "number" ? payload.exp * 1000 : readExpiresAtMs(accessToken);
    } catch {
        return { ok: false, reason: "expired" };
    }

    const ticketTtlSeconds = resolveTicketExpirationSeconds(accessTokenExpiresAtMs);

    if (ticketTtlSeconds <= 0) {
        return { ok: false, reason: "expired" };
    }

    try {
        const ticket = await new SignJWT({
            purpose: CHAT_WS_TICKET_PURPOSE,
            memberId,
        })
            .setProtectedHeader({ alg: "HS256" })
            .setSubject(memberId)
            .setIssuer(readChatWsTicketIssuer())
            .setAudience(readChatWsTicketAudience())
            .setJti(crypto.randomUUID())
            .setIssuedAt()
            .setExpirationTime(`${ticketTtlSeconds}s`)
            .sign(readChatWsTicketSecretKey());

        return {
            ok: true,
            authorization: `Bearer ${ticket}`,
            expiresAtMs: readExpiresAtMs(ticket),
        };
    } catch {
        return { ok: false, reason: "invalid" };
    }
}
