"use client";

import { useSyncExternalStore } from "react";
import { MY_SELLER_ID } from "@/features/product/model/Seller";

// 회원 세션과 별도로, 비로그인(다른 유저) 조회에도 내 상점 사진을 보여 주기 위한 공개 스냅샷이다.
const PUBLIC_PROFILE_KEY = "respark-my-seller-public";

export type MySellerPublicProfile = {
    sellerId: typeof MY_SELLER_ID;
    name?: string;
    imageUrl?: string;
};

const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedProfile: MySellerPublicProfile | null = null;
let cacheValid = false;

function emitPublicProfileChange() {
    listeners.forEach((listener) => listener());
}

function subscribePublicProfile(onStoreChange: () => void) {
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

function parsePublicProfile(raw: string | null): MySellerPublicProfile | null {
    if (!raw) {
        return null;
    }

    try {
        const parsed = JSON.parse(raw) as Partial<MySellerPublicProfile>;
        const name =
            typeof parsed.name === "string" && parsed.name.trim() !== ""
                ? parsed.name.trim()
                : undefined;
        const imageUrl =
            typeof parsed.imageUrl === "string" ? parsed.imageUrl.trim() : undefined;

        if (!name && !isPersistableImageUrl(imageUrl)) {
            return null;
        }

        return {
            sellerId: MY_SELLER_ID,
            name,
            imageUrl: isPersistableImageUrl(imageUrl) ? imageUrl : undefined,
        };
    } catch {
        return null;
    }
}

function getPublicProfileSnapshot(): MySellerPublicProfile | null {
    const raw = window.localStorage.getItem(PUBLIC_PROFILE_KEY);

    if (cacheValid && raw === cachedRaw) {
        return cachedProfile;
    }

    cachedRaw = raw;
    cachedProfile = parsePublicProfile(raw);
    cacheValid = true;
    return cachedProfile;
}

function getServerPublicProfileSnapshot(): MySellerPublicProfile | null {
    return null;
}

// 회원정보 수정·로그인 표시 세션이 바뀔 때 공개 상점 스냅샷도 맞춘다.
export function publishMySellerPublicProfile(input: {
    name?: string;
    imageUrl?: string;
}) {
    if (typeof window === "undefined") {
        return;
    }

    const name = input.name?.trim() || undefined;
    const imageUrl = isPersistableImageUrl(input.imageUrl) ? input.imageUrl : undefined;

    if (!name && !imageUrl) {
        window.localStorage.removeItem(PUBLIC_PROFILE_KEY);
        cacheValid = false;
        emitPublicProfileChange();
        return;
    }

    const next: MySellerPublicProfile = {
        sellerId: MY_SELLER_ID,
        name,
        imageUrl,
    };

    window.localStorage.setItem(PUBLIC_PROFILE_KEY, JSON.stringify(next));
    cacheValid = false;
    emitPublicProfileChange();
}

export function useMySellerPublicProfile(): MySellerPublicProfile | null {
    return useSyncExternalStore(
        subscribePublicProfile,
        getPublicProfileSnapshot,
        getServerPublicProfileSnapshot,
    );
}

export function resolveMySellerDisplay(input: {
    sellerId: string;
    fallbackName: string;
    fallbackImageUrl?: string;
    memberName?: string;
    memberImageUrl?: string;
    publicProfile?: MySellerPublicProfile | null;
}): { name: string; imageUrl?: string } {
    if (input.sellerId !== MY_SELLER_ID) {
        return {
            name: input.fallbackName,
            imageUrl: isPersistableImageUrl(input.fallbackImageUrl)
                ? input.fallbackImageUrl
                : undefined,
        };
    }

    // 로그인 회원 세션이 있으면 그걸 우선하고, 비로그인 조회는 공개 스냅샷을 쓴다.
    const name =
        input.memberName?.trim() ||
        input.publicProfile?.name?.trim() ||
        input.fallbackName;
    const imageUrl =
        (isPersistableImageUrl(input.memberImageUrl) ? input.memberImageUrl : undefined) ||
        (isPersistableImageUrl(input.publicProfile?.imageUrl)
            ? input.publicProfile?.imageUrl
            : undefined) ||
        (isPersistableImageUrl(input.fallbackImageUrl) ? input.fallbackImageUrl : undefined);

    return { name, imageUrl };
}
