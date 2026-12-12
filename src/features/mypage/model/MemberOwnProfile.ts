"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getMemberProfile } from "@/features/mypage/api/GetMemberProfile";

// 로그인 헤더·마이페이지용 본인 프로필. 공개 프로필(판매자 카드·상점)과 분리한다.

export type MemberOwnProfileView = {
    nickname: string;
    email: string;
    imageUrl?: string;
};

type ProfileCache = Record<string, MemberOwnProfileView | undefined>;

const OWN_PROFILE_RETRY_LIMIT = 3;
const OWN_PROFILE_RETRY_DELAY_MS = 1500;

const listeners = new Set<() => void>();
const EMPTY_PROFILE_CACHE: ProfileCache = {};
let cache: ProfileCache = EMPTY_PROFILE_CACHE;
const loadedMemberIds = new Set<string>();
const inflightByMemberId = new Map<string, Promise<MemberOwnProfileView | undefined>>();

function emitProfileChange() {
    listeners.forEach((listener) => listener());
}

function subscribeProfile(onStoreChange: () => void) {
    listeners.add(onStoreChange);
    return () => {
        listeners.delete(onStoreChange);
    };
}

function getProfileSnapshot(): ProfileCache {
    return cache;
}

function getServerProfileSnapshot(): ProfileCache {
    return EMPTY_PROFILE_CACHE;
}

function setCachedProfile(memberId: string, profile: MemberOwnProfileView | undefined) {
    cache = {
        ...cache,
        [memberId]: profile,
    };
    loadedMemberIds.add(memberId);
    emitProfileChange();
}

export function publishMemberOwnProfile(memberId: string, profile: MemberOwnProfileView): void {
    const trimmed = memberId.trim();

    if (trimmed === "") {
        return;
    }

    setCachedProfile(trimmed, {
        nickname: profile.nickname.trim(),
        email: profile.email.trim(),
        imageUrl: profile.imageUrl?.trim() || undefined,
    });
}

export function clearMemberOwnProfile(memberId?: string): void {
    if (memberId?.trim()) {
        const key = memberId.trim();
        const next = { ...cache };
        delete next[key];
        cache = next;
        loadedMemberIds.delete(key);
        inflightByMemberId.delete(key);
        emitProfileChange();
        return;
    }

    cache = EMPTY_PROFILE_CACHE;
    loadedMemberIds.clear();
    inflightByMemberId.clear();
    emitProfileChange();
}

export async function loadMemberOwnProfile(
    memberId: string,
): Promise<MemberOwnProfileView | undefined> {
    const trimmed = memberId.trim();

    if (!trimmed) {
        return undefined;
    }

    if (loadedMemberIds.has(trimmed)) {
        return cache[trimmed];
    }

    const existingInflight = inflightByMemberId.get(trimmed);

    if (existingInflight) {
        return existingInflight;
    }

    const request = getMemberProfile(trimmed)
        .then((result) => {
            if (!result.ok) {
                // 실패는 loaded로 두지 않아 다음 조회가 재시도할 수 있게 한다.
                return undefined;
            }

            const profile: MemberOwnProfileView = {
                nickname: result.profile.nickname,
                email: result.profile.email,
                imageUrl: result.imageUrl,
            };
            setCachedProfile(trimmed, profile);
            return profile;
        })
        .catch(() => {
            return undefined;
        })
        .finally(() => {
            inflightByMemberId.delete(trimmed);
        });

    inflightByMemberId.set(trimmed, request);
    return request;
}

export function useMemberOwnProfile(
    memberId: string | undefined,
): MemberOwnProfileView | undefined {
    const profiles = useSyncExternalStore(
        subscribeProfile,
        getProfileSnapshot,
        getServerProfileSnapshot,
    );
    const key = memberId?.trim() ?? "";
    const [retryTick, setRetryTick] = useState(0);
    const retryCountRef = useRef(0);

    useEffect(() => {
        retryCountRef.current = 0;
    }, [key]);

    useEffect(() => {
        if (!key || loadedMemberIds.has(key)) {
            return;
        }

        let cancelled = false;
        let timer: number | undefined;

        void loadMemberOwnProfile(key).then((profile) => {
            if (cancelled || profile || loadedMemberIds.has(key)) {
                return;
            }

            if (retryCountRef.current >= OWN_PROFILE_RETRY_LIMIT) {
                return;
            }

            retryCountRef.current += 1;
            timer = window.setTimeout(() => {
                setRetryTick((value) => value + 1);
            }, OWN_PROFILE_RETRY_DELAY_MS);
        });

        return () => {
            cancelled = true;
            if (timer !== undefined) {
                window.clearTimeout(timer);
            }
        };
    }, [key, retryTick]);

    if (!key) {
        return undefined;
    }

    return profiles[key];
}
