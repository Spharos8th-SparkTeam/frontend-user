"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { publishSellerPublicProfile } from "@/features/product/api/SellerPublicProfileActions";
import type {
    SellerImageMode,
    SellerPublicProfile,
} from "@/features/product/api/SellerPublicProfileStore";
import { resolveSellerId } from "@/features/product/model/Seller";

type ProfileCache = Record<string, SellerPublicProfile | undefined>;

const SELLER_PUBLIC_PROFILE_API_PATH = "/api/seller-public-profile";

const listeners = new Set<() => void>();
const EMPTY_PROFILE_CACHE: ProfileCache = {};
// Presigned GET은 1시간이라, 그 전에 다시 받아 만료 URL 403을 막는다.
export const SELLER_PUBLIC_PROFILE_CACHE_TTL_MS = 50 * 60 * 1000;
let cache: ProfileCache = EMPTY_PROFILE_CACHE;
const loadedSellerIds = new Set<string>();
const loadedAtBySellerId = new Map<string, number>();
const inflightBySellerId = new Map<string, Promise<SellerPublicProfile | undefined>>();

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

function readCacheKeys(sellerId: string): string[] {
    const trimmed = sellerId.trim();
    const resolved = resolveSellerId(trimmed);

    return trimmed === resolved ? [trimmed] : [trimmed, resolved];
}

function isFreshSellerProfile(sellerId: string): boolean {
    return readCacheKeys(sellerId).some((key) => {
        const loadedAt = loadedAtBySellerId.get(key);

        return (
            loadedSellerIds.has(key) &&
            loadedAt !== undefined &&
            Date.now() - loadedAt < SELLER_PUBLIC_PROFILE_CACHE_TTL_MS
        );
    });
}

function remainingSellerProfileTtlMs(sellerId: string): number {
    const loadedAt = readCacheKeys(sellerId)
        .map((key) => loadedAtBySellerId.get(key))
        .find((value) => value !== undefined);

    if (loadedAt === undefined) {
        return 0;
    }

    return Math.max(0, SELLER_PUBLIC_PROFILE_CACHE_TTL_MS - (Date.now() - loadedAt));
}

function readCachedSellerProfile(sellerId: string): SellerPublicProfile | undefined {
    for (const key of readCacheKeys(sellerId)) {
        if (Object.prototype.hasOwnProperty.call(cache, key)) {
            return cache[key];
        }
    }

    return undefined;
}

function setCachedProfile(sellerId: string, profile: SellerPublicProfile | undefined) {
    const key = resolveSellerId(sellerId);

    cache = {
        ...cache,
        [key]: profile,
        [sellerId]: profile,
    };
    const loadedAt = Date.now();
    loadedSellerIds.add(key);
    loadedSellerIds.add(sellerId);
    loadedAtBySellerId.set(key, loadedAt);
    loadedAtBySellerId.set(sellerId, loadedAt);
    emitProfileChange();
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function readProfilePayload(body: unknown): SellerPublicProfile | undefined {
    if (!isRecord(body)) {
        return undefined;
    }

    const name =
        typeof body.name === "string" && body.name.trim() !== "" ? body.name.trim() : undefined;
    const imageUrl =
        typeof body.imageUrl === "string" && body.imageUrl.trim() !== ""
            ? body.imageUrl.trim()
            : undefined;

    if (!name && !imageUrl) {
        return undefined;
    }

    return { name, imageUrl };
}

async function requestSellerPublicProfile(
    sellerId: string,
): Promise<SellerPublicProfile | undefined> {
    const response = await fetch(
        `${SELLER_PUBLIC_PROFILE_API_PATH}?sellerId=${encodeURIComponent(sellerId)}`,
        {
            method: "GET",
            credentials: "same-origin",
            headers: { Accept: "application/json" },
            cache: "no-store",
        },
    );

    if (response.status === 404) {
        return undefined;
    }

    if (!response.ok) {
        throw new Error(`상점 프로필을 불러오지 못했어요. (${response.status})`);
    }

    let body: unknown;

    try {
        body = await response.json();
    } catch {
        body = undefined;
    }

    return readProfilePayload(body);
}

export async function loadSellerPublicProfile(
    sellerId: string,
): Promise<SellerPublicProfile | undefined> {
    const trimmed = sellerId.trim();

    if (!trimmed) {
        return undefined;
    }

    if (isFreshSellerProfile(trimmed)) {
        return readCachedSellerProfile(trimmed);
    }

    const cacheKeys = readCacheKeys(trimmed);
    const existingInflight = cacheKeys
        .map((key) => inflightBySellerId.get(key))
        .find((value) => value !== undefined);

    if (existingInflight) {
        return existingInflight;
    }

    const request = requestSellerPublicProfile(trimmed)
        .then((profile) => {
            setCachedProfile(trimmed, profile);
            return profile;
        })
        .finally(() => {
            for (const key of cacheKeys) {
                inflightBySellerId.delete(key);
            }
        });

    for (const key of cacheKeys) {
        inflightBySellerId.set(key, request);
    }

    return request;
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
    const [refreshTick, setRefreshTick] = useState(0);

    useEffect(() => {
        if (!key) {
            return;
        }

        let cancelled = false;
        let timer: number | undefined;

        function scheduleRefresh() {
            if (cancelled) {
                return;
            }

            timer = window.setTimeout(() => {
                setRefreshTick((value) => value + 1);
            }, remainingSellerProfileTtlMs(key) || SELLER_PUBLIC_PROFILE_CACHE_TTL_MS);
        }

        if (isFreshSellerProfile(key)) {
            scheduleRefresh();
            return () => {
                cancelled = true;
                if (timer !== undefined) {
                    window.clearTimeout(timer);
                }
            };
        }

        void loadSellerPublicProfile(key)
            .catch(() => {
                // 실패해도 같은 키를 로드 완료로 두어 재요청 루프를 막는다.
                setCachedProfile(key, undefined);
            })
            .finally(() => {
                scheduleRefresh();
            });

        return () => {
            cancelled = true;
            if (timer !== undefined) {
                window.clearTimeout(timer);
            }
        };
    }, [key, refreshTick]);

    if (!key) {
        return undefined;
    }

    return profiles[key];
}
