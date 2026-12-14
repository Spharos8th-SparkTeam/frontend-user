"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useMemberSession } from "@/features/auth/model/MemberSession";

const WISH_KEY_PREFIX = "respark-wishes";
const LEGACY_WISH_KEY = "respark-wishes";
const MEMBER_SESSION_KEY = "respark-member";
const EMPTY_WISH_IDS: string[] = [];
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedScope = "";
let cachedIds: string[] = EMPTY_WISH_IDS;
let cacheValid = false;
let legacyWishDiscarded = false;

function emitWishChange() {
    listeners.forEach((listener) => listener());
}

function discardLegacyWishKey() {
    if (legacyWishDiscarded || typeof window === "undefined") {
        return;
    }

    legacyWishDiscarded = true;

    // 소유자 없는 공통 키는 어떤 회원에게도 넘기지 않고 버린다.
    if (window.localStorage.getItem(LEGACY_WISH_KEY) !== null) {
        window.localStorage.removeItem(LEGACY_WISH_KEY);
    }
}

function subscribeWish(onStoreChange: () => void) {
    listeners.add(onStoreChange);

    function onStorage(event: StorageEvent) {
        if (
            event.key === MEMBER_SESSION_KEY ||
            event.key === LEGACY_WISH_KEY ||
            event.key?.startsWith(`${WISH_KEY_PREFIX}:`) ||
            event.key === null
        ) {
            onStoreChange();
        }
    }

    window.addEventListener("storage", onStorage);

    return () => {
        listeners.delete(onStoreChange);
        window.removeEventListener("storage", onStorage);
    };
}

function getWishMemberScope(): string {
    if (typeof window === "undefined") {
        return "guest";
    }

    try {
        const raw = window.localStorage.getItem(MEMBER_SESSION_KEY);
        const parsed = raw ? (JSON.parse(raw) as { memberId?: unknown; email?: unknown }) : null;

        if (typeof parsed?.memberId === "string" && parsed.memberId.trim() !== "") {
            return parsed.memberId.trim();
        }

        if (typeof parsed?.email === "string" && parsed.email.trim() !== "") {
            return parsed.email.trim();
        }
    } catch {
        return "guest";
    }

    return "guest";
}

function wishStorageKey(scope = getWishMemberScope()): string {
    return `${WISH_KEY_PREFIX}:${scope}`;
}

function readWishIds(): string[] {
    discardLegacyWishKey();

    const scope = getWishMemberScope();
    const raw = window.localStorage.getItem(wishStorageKey(scope));

    if (cacheValid && raw === cachedRaw && scope === cachedScope) {
        return cachedIds;
    }

    cachedRaw = raw;
    cachedScope = scope;
    cacheValid = true;

    if (!raw) {
        cachedIds = EMPTY_WISH_IDS;
        return cachedIds;
    }

    try {
        const parsed = JSON.parse(raw) as unknown;
        cachedIds = Array.isArray(parsed)
            ? parsed.filter((id): id is string => typeof id === "string")
            : EMPTY_WISH_IDS;
    } catch {
        cachedIds = EMPTY_WISH_IDS;
    }

    return cachedIds;
}

function getWishStoreSnapshot(): string {
    if (typeof window === "undefined") {
        return "server";
    }

    discardLegacyWishKey();
    const scope = getWishMemberScope();

    return `${scope}\u0000${window.localStorage.getItem(wishStorageKey(scope)) ?? ""}`;
}

function getServerWishSnapshot(): string {
    return "server";
}

function memberScopeKey(member: { memberId?: string; email: string } | null): string {
    if (!member) {
        return "guest";
    }

    if (typeof member.memberId === "string" && member.memberId.trim() !== "") {
        return member.memberId.trim();
    }

    if (member.email.trim() !== "") {
        return member.email.trim();
    }

    return "guest";
}

export function toggleProductWish(productId: string) {
    const scope = getWishMemberScope();
    const current = readWishIds();
    const next = current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId];

    window.localStorage.setItem(wishStorageKey(scope), JSON.stringify(next));
    cacheValid = false;
    emitWishChange();
}

export function useWishedIds(): ReadonlySet<string> {
    // 같은 탭 로그인·로그아웃도 회원 스코프를 바로 반영한다.
    const { member } = useMemberSession();
    const snapshot = useSyncExternalStore(subscribeWish, getWishStoreSnapshot, getServerWishSnapshot);
    const scopeKey = memberScopeKey(member);

    return useMemo(() => {
        void snapshot;
        void scopeKey;

        if (typeof window === "undefined") {
            return new Set<string>();
        }

        return new Set(readWishIds());
    }, [snapshot, scopeKey]);
}

export function useWishMemberScope(): string {
    const { member } = useMemberSession();
    const snapshot = useSyncExternalStore(subscribeWish, getWishStoreSnapshot, getServerWishSnapshot);
    const scopeKey = memberScopeKey(member);

    return useMemo(() => {
        void snapshot;

        return scopeKey;
    }, [snapshot, scopeKey]);
}
