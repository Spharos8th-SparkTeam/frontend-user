"use client";

import {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useSyncExternalStore,
    type ReactNode,
} from "react";
import type { SocialProvider } from "@/components/molecules/SocialAuthGroup";
import { clearAuthSession } from "@/features/auth/api/AuthSessionCookie";
import { loginWithEmail } from "@/features/auth/api/LoginApi";
import { TEST_ACCOUNT } from "@/features/auth/model/TestAccount";
import { publishMySellerPublicProfile } from "@/features/product/model/MySellerPublicProfile";

const SESSION_KEY = "respark-member";

export type MemberProfile = {
    email: string;
    name: string;
    memberId?: string;
    imageUrl?: string;
};

export type MemberLoginResult = { ok: true } | { ok: false; message: string };
export type MemberLogoutResult = { ok: true } | { ok: false; message: string };

type MemberSessionValue = {
    member: MemberProfile | null;
    login: (email: string, password: string) => Promise<MemberLoginResult>;
    loginWithProfile: (member: MemberProfile) => void;
    loginWithSocial: (provider: SocialProvider) => Promise<MemberLoginResult>;
    logout: () => Promise<MemberLogoutResult>;
    clearDisplayMember: () => void;
};

const MemberSessionContext = createContext<MemberSessionValue | null>(null);
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedMember: MemberProfile | null = null;
let cacheValid = false;

function emitMemberChange() {
    listeners.forEach((listener) => listener());
}

function subscribeMember(onStoreChange: () => void) {
    listeners.add(onStoreChange);
    window.addEventListener("storage", onStoreChange);

    return () => {
        listeners.delete(onStoreChange);
        window.removeEventListener("storage", onStoreChange);
    };
}

function toDisplayProfile(parsed: Partial<MemberProfile>): MemberProfile | null {
    if (
        typeof parsed.email !== "string" ||
        parsed.email.trim() === "" ||
        typeof parsed.name !== "string" ||
        parsed.name.trim() === ""
    ) {
        return null;
    }

    const imageUrl =
        typeof parsed.imageUrl === "string" && parsed.imageUrl.trim() !== ""
            ? parsed.imageUrl.trim()
            : undefined;

    return {
        email: parsed.email.trim(),
        name: parsed.name.trim(),
        memberId:
            typeof parsed.memberId === "string" && parsed.memberId.trim() !== ""
                ? parsed.memberId.trim()
                : undefined,
        // blob URL은 새로고침 후 무효라 세션에 두지 않는다.
        imageUrl:
            imageUrl &&
            (imageUrl.startsWith("data:image/") ||
                imageUrl.startsWith("http://") ||
                imageUrl.startsWith("https://"))
                ? imageUrl
                : undefined,
    };
}

function parseMember(raw: string | null): MemberProfile | null {
    if (!raw) {
        return null;
    }

    try {
        const parsed = JSON.parse(raw) as Partial<MemberProfile>;

        return toDisplayProfile(parsed);
    } catch {
        return null;
    }
}

// 예전 세션에 남아 있던 Bearer 토큰은 localStorage에서 제거한다.
function stripStoredAccessToken() {
    const raw = window.localStorage.getItem(SESSION_KEY);

    if (!raw) {
        return;
    }

    try {
        const parsed = JSON.parse(raw) as Partial<MemberProfile> & { accessToken?: unknown };

        if (!("accessToken" in parsed)) {
            return;
        }

        const profile = toDisplayProfile(parsed);

        if (!profile) {
            window.localStorage.removeItem(SESSION_KEY);
            cacheValid = false;
            emitMemberChange();
            return;
        }

        saveMember(profile);
    } catch {
        return;
    }
}

function getMemberSnapshot(): MemberProfile | null {
    const raw = window.localStorage.getItem(SESSION_KEY);

    if (cacheValid && raw === cachedRaw) {
        return cachedMember;
    }

    cachedRaw = raw;
    cachedMember = parseMember(raw);
    cacheValid = true;
    return cachedMember;
}

function getServerMemberSnapshot(): MemberProfile | null {
    return null;
}

const SOCIAL_PROVIDER_CODE = {
    line: "LINE",
    google: "GOOGLE",
    x: "X",
    apple: "APPLE",
} as const;

function isQuotaExceededError(error: unknown): boolean {
    if (!(error instanceof DOMException)) {
        return false;
    }

    return (
        error.name === "QuotaExceededError" ||
        error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
        error.code === 22
    );
}

function saveMember(member: MemberProfile) {
    try {
        window.localStorage.setItem(
            SESSION_KEY,
            JSON.stringify({
                email: member.email,
                name: member.name,
                memberId: member.memberId,
                imageUrl: member.imageUrl,
            }),
        );
    } catch (error) {
        if (isQuotaExceededError(error)) {
            throw new Error(
                "프로필 사진 용량이 커서 저장하지 못했어요. 더 작은 사진을 선택하거나 사진을 뺀 뒤 다시 저장해 주세요.",
            );
        }

        throw error;
    }

    // 헤더·내 상점뿐 아니라 비로그인 판매자 조회에도 같은 사진이 보이도록 공개 스냅샷을 맞춘다.
    publishMySellerPublicProfile({
        name: member.name,
        imageUrl: member.imageUrl,
    });

    cacheValid = false;
    emitMemberChange();
}

export function clearDisplayMember() {
    window.localStorage.removeItem(SESSION_KEY);
    cacheValid = false;
    emitMemberChange();
}

export async function loginMember(email: string, password: string): Promise<MemberLoginResult> {
    const result = await loginWithEmail(email, password);

    if (!result.ok) {
        return result;
    }

    saveMember({
        email: result.member.email,
        name: result.member.name,
        memberId: result.member.memberId,
    });

    return { ok: true };
}

// 가입·로그인 응답처럼 이미 확인된 프로필로 표시용 세션을 만든다.
export function loginWithProfile(member: MemberProfile) {
    if (member.email.trim() === "" || member.name.trim() === "") {
        return;
    }

    saveMember({
        email: member.email.trim(),
        name: member.name.trim(),
        memberId: member.memberId?.trim() || undefined,
        imageUrl: member.imageUrl?.trim() || undefined,
    });
}

// POST /api/v1/auth/social/login 이 열리기 전까지 테스트 회원으로 세션을 만든다.
// 이전 이메일 로그인의 JWT 쿠키를 먼저 지운 뒤 데모 프로필만 둔다.
export async function loginWithSocial(provider: SocialProvider): Promise<MemberLoginResult> {
    const request = {
        provider: SOCIAL_PROVIDER_CODE[provider],
        providerUserId: `mock-${provider}`,
    };

    if (!request.provider || !request.providerUserId) {
        return { ok: false, message: "지원하지 않는 소셜 로그인입니다." };
    }

    try {
        await clearAuthSession();
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "이전 로그인 세션을 지우지 못했습니다. 다시 시도해 주세요.",
        };
    }

    saveMember({
        email: TEST_ACCOUNT.email,
        name: TEST_ACCOUNT.name,
        memberId: TEST_ACCOUNT.memberId,
    });

    return { ok: true };
}

export async function logoutMember(): Promise<MemberLogoutResult> {
    try {
        await clearAuthSession();
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "로그아웃에 실패했습니다. 다시 시도해 주세요.",
        };
    }

    clearDisplayMember();

    return { ok: true };
}

export function MemberSessionProvider({ children }: { children: ReactNode }) {
    const member = useSyncExternalStore(
        subscribeMember,
        getMemberSnapshot,
        getServerMemberSnapshot,
    );
    const value = useMemo(
        () => ({
            member,
            login: loginMember,
            loginWithProfile,
            loginWithSocial,
            logout: logoutMember,
            clearDisplayMember,
        }),
        [member],
    );

    useEffect(() => {
        stripStoredAccessToken();

        // 이미 세션에 있는 사진을 공개 상점 스냅샷에도 맞춰 비로그인 판매자 조회에 쓴다.
        const current = getMemberSnapshot();

        if (current) {
            publishMySellerPublicProfile({
                name: current.name,
                imageUrl: current.imageUrl,
            });
        }
    }, []);

    return <MemberSessionContext.Provider value={value}>{children}</MemberSessionContext.Provider>;
}

export function useMemberSession(): MemberSessionValue {
    const value = useContext(MemberSessionContext);

    if (!value) {
        throw new Error("MemberSessionProvider가 없습니다.");
    }

    return value;
}
