"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getMemberProfile } from "@/features/mypage/api/GetMemberProfile";
import { toDisplayProfileImageUrl } from "@/features/mypage/model/MemberProfileEdit";

// 로그인 헤더·마이페이지용 본인 프로필. 공개 프로필(판매자 카드·상점)과 분리한다.

export type MemberOwnProfileView = {
    nickname: string;
    email: string;
    imageUrl?: string;
};

type ProfileCache = Record<string, MemberOwnProfileView | undefined>;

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

export function publishMemberOwnProfile(
    memberId: string,
    profile: MemberOwnProfileView,
): void {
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
                setCachedProfile(trimmed, undefined);
                return undefined;
            }

            const profile: MemberOwnProfileView = {
                nickname: result.profile.nickname,
                email: result.profile.email,
                imageUrl: toDisplayProfileImageUrl(result.profile.profileImageKey),
            };
            setCachedProfile(trimmed, profile);
            return profile;
        })
        .catch(() => {
            setCachedProfile(trimmed, undefined);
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

    useEffect(() => {
        if (!key) {
            return;
        }

        if (loadedMemberIds.has(key)) {
            return;
        }

        void loadMemberOwnProfile(key);
    }, [key]);

    if (!key) {
        return undefined;
    }

    return profiles[key];
}
