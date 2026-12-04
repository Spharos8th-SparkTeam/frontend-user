"use server";

// 액세스 토큰은 localStorage에 두지 않고 HttpOnly 쿠키로만 보관한다.
// 주문 조회 주체는 쿠키의 회원 UUID가 아니라, 서명·만료가 검증된 JWT sub다.
import { errors, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { TEST_ACCOUNT } from "@/features/auth/model/TestAccount";

const ACCESS_TOKEN_COOKIE = "respark-access-token";
// 소셜 목업 전용. JWT 대신 데모 회원 UUID만 담아 프로필 쓰기 권한을 연다.
const DEMO_MEMBER_COOKIE = "respark-demo-member-id";
// backend-user HS256 비밀값과 같다. 표준 Base64 디코드 후 32바이트 이상이어야 한다.
const JWT_SECRET_MIN_BYTES = 32;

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

// 회원 서비스 Hs256Secret(Base64.getDecoder)과 같이 표준 Base64만 받는다.
// 앞뒤 공백은 trim으로 허용하고, 중간 공백·URL-safe(-_)·잘못된 패딩은 형식 오류다.
// 32바이트 키의 패딩 포함·생략 입력은 모두 허용한다.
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

    // 패딩 생략 시 Java Base64.getDecoder와 같이 length % 4 === 1은 거부한다.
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

    const decoded = Buffer.from(value, "base64");

    if (decoded.length < JWT_SECRET_MIN_BYTES) {
        throw new Error("JWT_SECRET_BASE64가 너무 짧습니다.");
    }

    return new Uint8Array(decoded);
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

// 회원 서비스 HS256 액세스 토큰의 서명·만료·iss·aud를 확인한 뒤 sub(회원 UUID)를 반환한다.
async function verifyAccessTokenMemberId(token: string): Promise<string> {
    const { payload } = await jwtVerify(token, readJwtSecretKey(), {
        algorithms: ["HS256"],
        issuer: readJwtIssuer(),
        audience: readJwtAudience(),
        requiredClaims: ["sub", "exp"],
    });
    const memberId = payload.sub?.trim();

    if (!memberId || !isUuid(memberId)) {
        throw new Error("로그인 토큰의 회원 정보가 올바르지 않습니다.");
    }

    return memberId;
}

export async function setAuthSession(authorization: string, memberId: string): Promise<void> {
    const token = readBearerToken(authorization);
    const trimmedMemberId = memberId.trim();

    if (!token || !isUuid(trimmedMemberId)) {
        throw new Error("인증 세션 값이 올바르지 않습니다.");
    }

    const verifiedMemberId = await verifyAccessTokenMemberId(token);

    if (verifiedMemberId !== trimmedMemberId) {
        throw new Error("로그인 토큰과 회원 정보가 일치하지 않습니다.");
    }

    const jar = await cookies();

    jar.set(ACCESS_TOKEN_COOKIE, `Bearer ${token}`, AUTH_COOKIE_OPTIONS);
    // 이메일 JWT가 있으면 데모 세션은 쓰지 않는다.
    jar.delete(DEMO_MEMBER_COOKIE);
    // 예전 회원 UUID 전용 쿠키는 더 이상 쓰지 않는다.
    jar.delete("respark-member-id");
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
    jar.delete("respark-member-id");
    jar.set(DEMO_MEMBER_COOKIE, trimmedMemberId, AUTH_COOKIE_OPTIONS);
}

export async function clearAuthSession(): Promise<void> {
    const jar = await cookies();

    jar.delete(ACCESS_TOKEN_COOKIE);
    jar.delete(DEMO_MEMBER_COOKIE);
    jar.delete("respark-member-id");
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
    const authorization = await readAuthAccessToken();

    if (!authorization) {
        return { ok: false, reason: "missing" };
    }

    const token = readBearerToken(authorization);

    if (!token) {
        return { ok: false, reason: "invalid" };
    }

    try {
        const memberId = await verifyAccessTokenMemberId(token);

        return { ok: true, memberId };
    } catch (error) {
        if (error instanceof errors.JWTExpired) {
            return { ok: false, reason: "expired" };
        }

        return { ok: false, reason: "invalid" };
    }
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
