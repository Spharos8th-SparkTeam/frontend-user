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
import {
    clearAuthSession,
    setDemoMemberSession,
} from "@/features/auth/api/AuthSessionActions";
import { loginWithEmail } from "@/features/auth/api/LoginApi";
import { TEST_ACCOUNT } from "@/features/auth/model/TestAccount";
import {
    disconnectChatWebSocket,
    resetChatWebSocketReconnectPause,
} from "@/features/chat/api/ChatWebSocketClient";
import { clearMemberOwnProfile } from "@/features/mypage/model/MemberOwnProfile";
import { saveSellerPublicProfile } from "@/features/product/model/SellerPublicProfile";

const SESSION_KEY = "respark-member";
const LEGACY_PUBLIC_PROFILE_KEY = "respark-my-seller-public";

export type MemberProfile = {
    email: string;
    name: string;
    memberId?: string;
    // 표시용. localStorage에는 넣지 않고 판매자 공개 프로필을 단일 저장소로 쓴다.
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

function isPersistableImageUrl(value: string | undefined): value is string {
    return Boolean(
        value &&
            (value.startsWith("data:image/") ||
                value.startsWith("http://") ||
                value.startsWith("https://")),
    );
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

    return {
        email: parsed.email.trim(),
        name: parsed.name.trim(),
        memberId:
            typeof parsed.memberId === "string" && parsed.memberId.trim() !== ""
                ? parsed.memberId.trim()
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
        // 사진은 판매자 공개 프로필에만 두고, 세션에는 계정 정보만 저장한다.
        window.localStorage.setItem(
            SESSION_KEY,
            JSON.stringify({
                email: member.email,
                name: member.name,
                memberId: member.memberId,
            }),
        );
    } catch (error) {
        if (isQuotaExceededError(error)) {
            throw new Error(
                "회원 정보를 저장하지 못했어요. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.",
            );
        }

        throw error;
    }

    cacheValid = false;
    emitMemberChange();
}

// 소유자를 확인할 수 있는 예전 사진만 서버로 옮기고, 성공 후에만 원본을 정리한다.
async function migrateLegacyProfilePhotos(memberId: string | undefined) {
    if (!memberId) {
        return;
    }

    const sessionRaw = window.localStorage.getItem(SESSION_KEY);
    const legacyRaw = window.localStorage.getItem(LEGACY_PUBLIC_PROFILE_KEY);
    let ownedSessionImageUrl: string | undefined;
    let ownedLegacyName: string | undefined;
    let ownedLegacyImageUrl: string | undefined;
    let hasLegacySessionFields = false;
    let removeOrphanLegacySnapshot = false;

    if (sessionRaw) {
        try {
            const parsed = JSON.parse(sessionRaw) as Partial<MemberProfile> & {
                accessToken?: unknown;
                imageUrl?: unknown;
            };
            const sessionOwnerId =
                typeof parsed.memberId === "string" && parsed.memberId.trim() !== ""
                    ? parsed.memberId.trim()
                    : undefined;

            hasLegacySessionFields = "accessToken" in parsed || "imageUrl" in parsed;

            // 세션 사진은 같은 객체의 memberId가 현재 회원과 같을 때만 이전한다.
            if (
                sessionOwnerId === memberId &&
                typeof parsed.imageUrl === "string" &&
                isPersistableImageUrl(parsed.imageUrl)
            ) {
                ownedSessionImageUrl = parsed.imageUrl;
            }
        } catch {
            // 세션 파싱 실패는 아래에서 일반 저장으로 이어지지 않는다.
        }
    }

    if (legacyRaw) {
        try {
            const parsed = JSON.parse(legacyRaw) as {
                name?: unknown;
                imageUrl?: unknown;
                memberId?: unknown;
                sellerId?: unknown;
            };
            const legacyOwnerId =
                (typeof parsed.memberId === "string" && parsed.memberId.trim()) ||
                (typeof parsed.sellerId === "string" && parsed.sellerId.trim()) ||
                undefined;

            if (!legacyOwnerId) {
                // 소유자를 알 수 없는 스냅샷은 다른 회원에게 넘기지 않고 제거한다.
                removeOrphanLegacySnapshot = true;
            } else if (legacyOwnerId === memberId) {
                ownedLegacyName =
                    typeof parsed.name === "string" ? parsed.name.trim() : undefined;
                ownedLegacyImageUrl =
                    typeof parsed.imageUrl === "string" && isPersistableImageUrl(parsed.imageUrl)
                        ? parsed.imageUrl
                        : undefined;
            }
        } catch {
            removeOrphanLegacySnapshot = true;
        }
    }

    const imageUrl = ownedSessionImageUrl || ownedLegacyImageUrl;
    const name = ownedLegacyName || getMemberSnapshot()?.name;

    if (
        !imageUrl &&
        !ownedLegacyName &&
        !removeOrphanLegacySnapshot &&
        !hasLegacySessionFields
    ) {
        return;
    }

    if (imageUrl || ownedLegacyName) {
        await saveSellerPublicProfile({
            expectedMemberId: memberId,
            name,
            imageUrl,
            imageMode: imageUrl ? "set" : "omit",
        });

        // 소유가 확인된 스냅샷만 이전 성공 후 정리한다.
        if (legacyRaw && (ownedLegacyName || ownedLegacyImageUrl)) {
            window.localStorage.removeItem(LEGACY_PUBLIC_PROFILE_KEY);
        }
    } else if (removeOrphanLegacySnapshot && legacyRaw) {
        // 소유자를 알 수 없는 스냅샷은 게시하지 않고 제거한다.
        window.localStorage.removeItem(LEGACY_PUBLIC_PROFILE_KEY);
    }

    if (hasLegacySessionFields) {
        const profile = getMemberSnapshot();

        if (profile) {
            saveMember(profile);
        }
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

export function clearDisplayMember() {
    window.localStorage.removeItem(SESSION_KEY);
    cacheValid = false;
    clearMemberOwnProfile();
    emitMemberChange();
}

export async function loginMember(email: string, password: string): Promise<MemberLoginResult> {
    const result = await loginWithEmail(email, password);

    if (!result.ok) {
        return result;
    }

    // 로그인 응답에 사진이 없어도 판매자 공개 프로필 사진은 건드리지 않는다.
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
        // JWT는 지우고, 프로필 수정용 데모 회원 세션만 연다.
        await setDemoMemberSession(TEST_ACCOUNT.memberId);
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "소셜 데모 세션을 만들지 못했습니다. 다시 시도해 주세요.",
        };
    }

    // 소셜 목업 로그인도 사진 필드를 생략하므로 기존 공개 프로필 사진을 유지한다.
    saveMember({
        email: TEST_ACCOUNT.email,
        name: TEST_ACCOUNT.name,
        memberId: TEST_ACCOUNT.memberId,
    });

    return { ok: true };
}

export async function logoutMember(): Promise<MemberLogoutResult> {
    // 쿠키를 지우기 전에 WS를 닫아, 만료·무효 토큰으로 재연결을 시도하지 않게 한다.
    disconnectChatWebSocket();
    resetChatWebSocketReconnectPause();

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
        void migrateLegacyProfilePhotos(member?.memberId).catch(() => {
            // 이전 실패 시 원본을 남겨 다음 진입에서 다시 시도한다.
        });
    }, [member?.memberId]);

    return <MemberSessionContext.Provider value={value}>{children}</MemberSessionContext.Provider>;
}

export function useMemberSession(): MemberSessionValue {
    const value = useContext(MemberSessionContext);

    if (!value) {
        throw new Error("MemberSessionProvider가 없습니다.");
    }

    return value;
}
