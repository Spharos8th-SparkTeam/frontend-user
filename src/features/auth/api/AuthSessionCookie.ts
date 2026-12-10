import "server-only";

// 액세스 토큰은 localStorage에 두지 않고 HttpOnly 쿠키로만 보관한다.
// 서명 검증은 Gateway·백엔드에 맡기고, FE는 토큰을 opaque로 저장한다.
// 이 모듈은 server-only라 클라이언트가 setAuthSession을 직접 호출할 수 없다.
import { decodeJwt } from "jose";
import { cookies } from "next/headers";
import { TEST_ACCOUNT } from "@/features/auth/model/TestAccount";

const ACCESS_TOKEN_COOKIE = "respark-access-token";
const MEMBER_ID_COOKIE = "respark-member-id";
// 소셜 목업 전용. JWT 대신 데모 회원 UUID만 담아 프로필 쓰기 권한을 연다.
const DEMO_MEMBER_COOKIE = "respark-demo-member-id";

const AUTH_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24,
};

// 운영에서는 끄고, 로컬·미리보기만 ALLOW_DEMO_AUTH=true 로 명시적으로 연다.
function isDemoAuthEnabled(): boolean {
    if (process.env.NODE_ENV === "production") {
        return false;
    }

    return process.env.ALLOW_DEMO_AUTH === "true";
}

function isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        value,
    );
}

function readBearerToken(authorization: string): string | undefined {
    const trimmed = authorization.trim();

    if (!trimmed.toLowerCase().startsWith("bearer ")) {
        return undefined;
    }

    const token = trimmed.slice("Bearer ".length).trim();

    return token === "" ? undefined : token;
}

type AccessTokenClaimsState =
    | { ok: true; memberId: string; expiresAtMs: number }
    | { ok: false; reason: "expired" | "invalid" };

// 서명은 검증하지 않는다. exp·sub 형태와 memberId 바인딩만 확인한다.
function readAccessTokenClaims(token: string, expectedMemberId?: string): AccessTokenClaimsState {
    try {
        const payload = decodeJwt(token);
        const exp = payload.exp;
        const sub = payload.sub?.trim();

        if (typeof exp !== "number" || !sub || !isUuid(sub)) {
            return { ok: false, reason: "invalid" };
        }

        if (exp * 1000 <= Date.now()) {
            return { ok: false, reason: "expired" };
        }

        if (expectedMemberId && sub !== expectedMemberId) {
            return { ok: false, reason: "invalid" };
        }

        return { ok: true, memberId: sub, expiresAtMs: exp * 1000 };
    } catch {
        return { ok: false, reason: "invalid" };
    }
}

// LoginApi·SocialAuthApi 등 서버 전용 경로에서만 호출한다.
export async function setAuthSession(authorization: string, memberId: string): Promise<void> {
    const token = readBearerToken(authorization);
    const trimmedMemberId = memberId.trim();

    if (!token || !isUuid(trimmedMemberId)) {
        throw new Error("인증 세션 값이 올바르지 않습니다.");
    }

    const claims = readAccessTokenClaims(token, trimmedMemberId);

    if (!claims.ok) {
        throw new Error(
            claims.reason === "expired"
                ? "로그인 토큰이 만료되었습니다."
                : "로그인 토큰과 회원 정보가 일치하지 않습니다.",
        );
    }

    const jar = await cookies();

    jar.set(ACCESS_TOKEN_COOKIE, `Bearer ${token}`, AUTH_COOKIE_OPTIONS);
    jar.set(MEMBER_ID_COOKIE, trimmedMemberId, AUTH_COOKIE_OPTIONS);
    // 이메일 JWT가 있으면 데모 세션은 쓰지 않는다.
    jar.delete(DEMO_MEMBER_COOKIE);
}

// 소셜 목업 로그인용. 데모 모드에서만 실 JWT 없이 데모 회원 프로필 쓰기를 연다.
export async function setDemoMemberSession(memberId: string): Promise<void> {
    if (!isDemoAuthEnabled()) {
        throw new Error("데모 로그인은 로컬 데모 모드에서만 사용할 수 있습니다.");
    }

    const trimmedMemberId = memberId.trim();

    if (trimmedMemberId !== TEST_ACCOUNT.memberId) {
        throw new Error("데모 회원 세션 값이 올바르지 않습니다.");
    }

    const jar = await cookies();

    jar.delete(ACCESS_TOKEN_COOKIE);
    jar.delete(MEMBER_ID_COOKIE);
    jar.set(DEMO_MEMBER_COOKIE, trimmedMemberId, AUTH_COOKIE_OPTIONS);
}

export async function clearAuthSession(): Promise<void> {
    const jar = await cookies();

    jar.delete(ACCESS_TOKEN_COOKIE);
    jar.delete(MEMBER_ID_COOKIE);
    jar.delete(DEMO_MEMBER_COOKIE);
}

export async function readAuthAccessToken(): Promise<string | undefined> {
    const jar = await cookies();
    const authorization = jar.get(ACCESS_TOKEN_COOKIE)?.value?.trim();

    if (!authorization) {
        return undefined;
    }

    const token = readBearerToken(authorization);

    return token ? `Bearer ${token}` : undefined;
}

export type AuthMemberSession =
    | { ok: true; memberId: string }
    | { ok: false; reason: "missing" | "expired" | "invalid" };

export async function readAuthMemberSession(): Promise<AuthMemberSession> {
    const jar = await cookies();
    const authorization = jar.get(ACCESS_TOKEN_COOKIE)?.value?.trim();
    const memberIdCookie = jar.get(MEMBER_ID_COOKIE)?.value?.trim();

    // access token만 있어도 JWT sub로 회원 식별이 가능하다. member-id 쿠키는 보조다.
    if (!authorization) {
        return { ok: false, reason: "missing" };
    }

    if (memberIdCookie && !isUuid(memberIdCookie)) {
        return { ok: false, reason: "invalid" };
    }

    const token = readBearerToken(authorization);

    if (!token) {
        return { ok: false, reason: "invalid" };
    }

    const claims = readAccessTokenClaims(
        token,
        memberIdCookie && isUuid(memberIdCookie) ? memberIdCookie : undefined,
    );

    if (!claims.ok) {
        return { ok: false, reason: claims.reason };
    }

    // 구 로그인 세션처럼 member-id 쿠키가 비어 있으면 JWT sub로 채운다.
    if (!memberIdCookie) {
        try {
            jar.set(MEMBER_ID_COOKIE, claims.memberId, AUTH_COOKIE_OPTIONS);
        } catch {
            // 렌더 경로 등에서 set이 막히면 읽기 결과만 반환한다.
        }
    }

    return { ok: true, memberId: claims.memberId };
}

export async function readVerifiedAuthMemberId(): Promise<string | undefined> {
    const session = await readAuthMemberSession();

    return session.ok ? session.memberId : undefined;
}

// 프로필 쓰기용. JWT 회원을 우선하고, 데모 모드일 때만 소셜 목업 세션을 허용한다.
export async function readAuthorizedMemberId(): Promise<string | undefined> {
    const verifiedMemberId = await readVerifiedAuthMemberId();

    if (verifiedMemberId) {
        return verifiedMemberId;
    }

    if (!isDemoAuthEnabled()) {
        return undefined;
    }

    const jar = await cookies();
    const demoMemberId = jar.get(DEMO_MEMBER_COOKIE)?.value?.trim();

    if (demoMemberId && isUuid(demoMemberId) && demoMemberId === TEST_ACCOUNT.memberId) {
        return demoMemberId;
    }

    return undefined;
}
