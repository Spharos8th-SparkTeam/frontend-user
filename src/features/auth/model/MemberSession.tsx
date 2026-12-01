"use client";

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { SocialProvider } from "@/components/molecules/SocialAuthGroup";
import { loginWithEmail } from "@/features/auth/api/LoginApi";
import { TEST_ACCOUNT } from "@/features/auth/model/TestAccount";

const SESSION_KEY = "respark-member";

export type MemberProfile = {
    email: string;
    name: string;
    memberId?: string;
    // 로그인 200 Authorization 헤더 전체(Bearer 포함). 토큰 원문은 로그에 남기지 않는다.
    accessToken?: string;
};

export type MemberLoginResult = { ok: true } | { ok: false; message: string };

type MemberSessionValue = {
    member: MemberProfile | null;
    login: (email: string, password: string) => Promise<MemberLoginResult>;
    loginWithProfile: (member: MemberProfile) => void;
    loginWithSocial: (provider: SocialProvider) => void;
    logout: () => void;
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

function parseMember(raw: string | null): MemberProfile | null {
    if (!raw) {
        return null;
    }

    try {
        const parsed = JSON.parse(raw) as Partial<MemberProfile>;

        if (
            typeof parsed.email === "string" &&
            parsed.email.trim() !== "" &&
            typeof parsed.name === "string" &&
            parsed.name.trim() !== ""
        ) {
            return {
                email: parsed.email.trim(),
                name: parsed.name.trim(),
                memberId:
                    typeof parsed.memberId === "string" && parsed.memberId.trim() !== ""
                        ? parsed.memberId.trim()
                        : undefined,
                accessToken:
                    typeof parsed.accessToken === "string" &&
                    parsed.accessToken.trim().toLowerCase().startsWith("bearer ")
                        ? parsed.accessToken.trim()
                        : undefined,
            };
        }
    } catch {
        return null;
    }

    return null;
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

function saveMember(member: MemberProfile) {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(member));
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
        accessToken: result.authorization,
    });

    return { ok: true };
}

// 가입·로그인 응답처럼 이미 확인된 프로필로 세션을 만든다.
export function loginWithProfile(member: MemberProfile) {
    if (member.email.trim() === "" || member.name.trim() === "") {
        return;
    }

    saveMember({
        email: member.email.trim(),
        name: member.name.trim(),
        memberId: member.memberId?.trim() || undefined,
        accessToken: member.accessToken?.trim() || undefined,
    });
}

// POST /api/v1/auth/social/login 이 열리기 전까지 테스트 회원으로 세션을 만든다.
export function loginWithSocial(provider: SocialProvider) {
    const request = {
        provider: SOCIAL_PROVIDER_CODE[provider],
        providerUserId: `mock-${provider}`,
    };

    if (!request.provider || !request.providerUserId) {
        return;
    }

    saveMember({
        email: TEST_ACCOUNT.email,
        name: TEST_ACCOUNT.name,
        memberId: TEST_ACCOUNT.memberId,
    });
}

export function logoutMember() {
    window.localStorage.removeItem(SESSION_KEY);
    cacheValid = false;
    emitMemberChange();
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
        }),
        [member],
    );

    return <MemberSessionContext.Provider value={value}>{children}</MemberSessionContext.Provider>;
}

export function useMemberSession(): MemberSessionValue {
    const value = useContext(MemberSessionContext);

    if (!value) {
        throw new Error("MemberSessionProvider가 없습니다.");
    }

    return value;
}
