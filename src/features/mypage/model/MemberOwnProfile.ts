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
// Presigned GET 만료(1시간) 전에 표시 URL을 다시 받는다.
const OWN_PROFILE_IMAGE_REFRESH_MS = 50 * 60 * 1000;
const OWN_PROFILE_IMAGE_REFRESH_CHECK_MS = 60 * 1000;

const listeners = new Set<() => void>();
const EMPTY_PROFILE_CACHE: ProfileCache = {};
let cache: ProfileCache = EMPTY_PROFILE_CACHE;
const loadedMemberIds = new Set<string>();
const loadedAtByMemberId = new Map<string, number>();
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

function isProfileCacheFresh(memberId: string): boolean {
    const loadedAt = loadedAtByMemberId.get(memberId);

    if (!loadedAt) {
        return false;
    }

    return Date.now() - loadedAt < OWN_PROFILE_IMAGE_REFRESH_MS;
}

function setCachedProfile(memberId: string, profile: MemberOwnProfileView | undefined) {
    cache = {
        ...cache,
        [memberId]: profile,
    };
    loadedMemberIds.add(memberId);
    loadedAtByMemberId.set(memberId, Date.now());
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
        loadedAtByMemberId.delete(key);
        inflightByMemberId.delete(key);
        emitProfileChange();
        return;
    }

    cache = EMPTY_PROFILE_CACHE;
    loadedMemberIds.clear();
    loadedAtByMemberId.clear();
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

    if (loadedMemberIds.has(trimmed) && isProfileCacheFresh(trimmed)) {
        return cache[trimmed];
    }

    if (loadedMemberIds.has(trimmed) && !isProfileCacheFresh(trimmed)) {
        loadedMemberIds.delete(trimmed);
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
        if (!key) {
            return;
        }

        let cancelled = false;
        let timer: number | undefined;

        const loadOrRefresh = () => {
            if (loadedMemberIds.has(key) && isProfileCacheFresh(key)) {
                return;
            }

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
        };

        loadOrRefresh();

        const refreshTimer = window.setInterval(() => {
            // 한 번 받은 서명 URL만 만료 전에 다시 받는다. 조회 실패는 재시도 한도를 따른다.
            if (loadedMemberIds.has(key) && !isProfileCacheFresh(key)) {
                retryCountRef.current = 0;
                loadOrRefresh();
            }
        }, OWN_PROFILE_IMAGE_REFRESH_CHECK_MS);

        return () => {
            cancelled = true;
            if (timer !== undefined) {
                window.clearTimeout(timer);
            }
            window.clearInterval(refreshTimer);
        };
    }, [key, retryTick]);

    if (!key) {
        return undefined;
    }

    return profiles[key];
}
