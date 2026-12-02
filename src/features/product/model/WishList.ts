"use client";

import { useMemo, useSyncExternalStore } from "react";

const WISH_KEY = "respark-wishes";
const EMPTY_WISH_IDS: string[] = [];
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedIds: string[] = EMPTY_WISH_IDS;
let cacheValid = false;

function emitWishChange() {
    listeners.forEach((listener) => listener());
}

function subscribeWish(onStoreChange: () => void) {
    listeners.add(onStoreChange);
    window.addEventListener("storage", onStoreChange);

    return () => {
        listeners.delete(onStoreChange);
        window.removeEventListener("storage", onStoreChange);
    };
}

function readWishIds(): string[] {
    const raw = window.localStorage.getItem(WISH_KEY);

    if (cacheValid && raw === cachedRaw) {
        return cachedIds;
    }

    cachedRaw = raw;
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

function getServerWishIds(): string[] {
    return EMPTY_WISH_IDS;
}

export function toggleProductWish(productId: string) {
    const current = readWishIds();
    const next = current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId];

    window.localStorage.setItem(WISH_KEY, JSON.stringify(next));
    cacheValid = false;
    emitWishChange();
}

export function useWishedIds(): ReadonlySet<string> {
    const wishIds = useSyncExternalStore(subscribeWish, readWishIds, getServerWishIds);

    return useMemo(() => new Set(wishIds), [wishIds]);
}
