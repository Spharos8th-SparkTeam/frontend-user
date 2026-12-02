"use server";

// 액세스 토큰은 localStorage에 두지 않고 HttpOnly 쿠키로만 보관한다.
import { cookies } from "next/headers";

const ACCESS_TOKEN_COOKIE = "respark-access-token";
const MEMBER_ID_COOKIE = "respark-member-id";

const AUTH_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24,
};

function isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        value,
    );
}

export async function setAuthSession(authorization: string, memberId: string): Promise<void> {
    const trimmedAuthorization = authorization.trim();
    const trimmedMemberId = memberId.trim();

    if (!trimmedAuthorization.toLowerCase().startsWith("bearer ") || !isUuid(trimmedMemberId)) {
        throw new Error("인증 세션 값이 올바르지 않습니다.");
    }

    const jar = await cookies();

    jar.set(ACCESS_TOKEN_COOKIE, trimmedAuthorization, AUTH_COOKIE_OPTIONS);
    jar.set(MEMBER_ID_COOKIE, trimmedMemberId, AUTH_COOKIE_OPTIONS);
}

export async function clearAuthSession(): Promise<void> {
    const jar = await cookies();

    jar.delete(ACCESS_TOKEN_COOKIE);
    jar.delete(MEMBER_ID_COOKIE);
}

export async function readAuthAccessToken(): Promise<string | undefined> {
    const jar = await cookies();
    const authorization = jar.get(ACCESS_TOKEN_COOKIE)?.value?.trim();

    if (!authorization || !authorization.toLowerCase().startsWith("bearer ")) {
        return undefined;
    }

    const token = authorization.slice("Bearer ".length).trim();

    if (token === "") {
        return undefined;
    }

    return `Bearer ${token}`;
}

export async function readAuthMemberId(): Promise<string | undefined> {
    const jar = await cookies();
    const memberId = jar.get(MEMBER_ID_COOKIE)?.value?.trim();

    if (!memberId || !isUuid(memberId)) {
        return undefined;
    }

    return memberId;
}
