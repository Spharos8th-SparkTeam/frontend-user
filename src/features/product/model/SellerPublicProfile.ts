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

type ProfileCache = Record<string, SellerPublicProfile | undefined>;

const listeners = new Set<() => void>();
let cache: ProfileCache = {};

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
    return {};
}

function setCachedProfile(sellerId: string, profile: SellerPublicProfile | undefined) {
    cache = {
        ...cache,
        [sellerId]: profile,
    };
    emitProfileChange();
}

export async function loadSellerPublicProfile(
    sellerId: string,
): Promise<SellerPublicProfile | undefined> {
    const profile = await fetchSellerPublicProfile(sellerId);
    setCachedProfile(sellerId, profile);
    return profile;
}

export async function saveSellerPublicProfile(input: {
    sellerId: string;
    name?: string;
    imageUrl?: string;
    imageMode: SellerImageMode;
}): Promise<SellerPublicProfile> {
    const profile = await publishSellerPublicProfile(input);
    setCachedProfile(input.sellerId, profile);
    return profile;
}

export function useSellerPublicProfile(sellerId: string): SellerPublicProfile | undefined {
    const profiles = useSyncExternalStore(
        subscribeProfile,
        getProfileSnapshot,
        getServerProfileSnapshot,
    );

    useEffect(() => {
        void loadSellerPublicProfile(sellerId);
    }, [sellerId]);

    return profiles[sellerId];
}
