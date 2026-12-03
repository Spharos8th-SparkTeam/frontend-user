"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
    fetchSellerPublicProfile,
    publishSellerPublicProfile,
} from "@/features/product/api/SellerPublicProfileActions";
import type {
    SellerImageMode,
    SellerPublicProfile,
} from "@/features/product/api/SellerPublicProfileStore";
import { resolveSellerId } from "@/features/product/model/Seller";

type ProfileCache = Record<string, SellerPublicProfile | undefined>;

const listeners = new Set<() => void>();
const EMPTY_PROFILE_CACHE: ProfileCache = {};
let cache: ProfileCache = EMPTY_PROFILE_CACHE;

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

// useSyncExternalStore는 서버 스냅샷 참조가 매 렌더 같아야 한다.
function getServerProfileSnapshot(): ProfileCache {
    return EMPTY_PROFILE_CACHE;
}

function setCachedProfile(sellerId: string, profile: SellerPublicProfile | undefined) {
    const key = resolveSellerId(sellerId);

    cache = {
        ...cache,
        [key]: profile,
        [sellerId]: profile,
    };
    emitProfileChange();
}

export async function loadSellerPublicProfile(
    sellerId: string,
): Promise<SellerPublicProfile | undefined> {
    const trimmed = sellerId.trim();

    if (!trimmed) {
        return undefined;
    }

    const profile = await fetchSellerPublicProfile(trimmed);
    setCachedProfile(trimmed, profile);
    return profile;
}

export async function saveSellerPublicProfile(input: {
    expectedMemberId: string;
    name?: string;
    imageUrl?: string;
    imageMode: SellerImageMode;
}): Promise<SellerPublicProfile & { sellerId: string }> {
    const profile = await publishSellerPublicProfile(input);
    setCachedProfile(profile.sellerId, {
        name: profile.name,
        imageUrl: profile.imageUrl,
    });
    return profile;
}

export function useSellerPublicProfile(sellerId: string | undefined): SellerPublicProfile | undefined {
    const profiles = useSyncExternalStore(
        subscribeProfile,
        getProfileSnapshot,
        getServerProfileSnapshot,
    );
    const key = sellerId?.trim() ? resolveSellerId(sellerId.trim()) : "";

    useEffect(() => {
        if (!key) {
            return;
        }

        void loadSellerPublicProfile(key);
    }, [key]);

    if (!key) {
        return undefined;
    }

    return profiles[key];
}
