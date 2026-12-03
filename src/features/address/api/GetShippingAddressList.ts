"use client";

import { useSyncExternalStore } from "react";
import { SHIPPING_ADDRESS_MOCK_LIST } from "@/features/address/mocks/ShippingAddressMock";
import {
    sortShippingAddresses,
    withSingleDefaultAddress,
    type ShippingAddress,
} from "@/features/address/model/ShippingAddress";

const SHIPPING_ADDRESS_KEY_PREFIX = "respark-shipping-addresses";
const LEGACY_SHIPPING_ADDRESS_KEY = "respark-shipping-addresses";
const MEMBER_SESSION_KEY = "respark-member";
const EMPTY_SHIPPING_ADDRESS_LIST: ShippingAddress[] = [];
const listeners = new Set<() => void>();

let cachedScope = "";
let cachedRaw: string | null = null;
let cachedList: ShippingAddress[] = EMPTY_SHIPPING_ADDRESS_LIST;
let cacheValid = false;

function emitShippingAddressChange() {
    listeners.forEach((listener) => listener());
}

function subscribeShippingAddress(onStoreChange: () => void) {
    listeners.add(onStoreChange);

    function onStorage(event: StorageEvent) {
        if (
            event.key === MEMBER_SESSION_KEY ||
            event.key === LEGACY_SHIPPING_ADDRESS_KEY ||
            event.key?.startsWith(`${SHIPPING_ADDRESS_KEY_PREFIX}:`) ||
            event.key === null
        ) {
            cacheValid = false;
            onStoreChange();
        }
    }

    window.addEventListener("storage", onStorage);

    return () => {
        listeners.delete(onStoreChange);
        window.removeEventListener("storage", onStorage);
    };
}

function getMemberScope(): string {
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

function shippingAddressStorageKey(scope = getMemberScope()): string {
    return `${SHIPPING_ADDRESS_KEY_PREFIX}:${scope}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function isShippingAddress(value: unknown): value is ShippingAddress {
    if (!isRecord(value)) {
        return false;
    }

    return (
        typeof value.id === "string" &&
        value.id.trim() !== "" &&
        typeof value.recipientName === "string" &&
        typeof value.phoneNumber === "string" &&
        typeof value.addressLine === "string" &&
        typeof value.addressDetail === "string" &&
        typeof value.postcode === "string" &&
        typeof value.defaultAddress === "boolean"
    );
}

function cloneMockList(): ShippingAddress[] {
    return SHIPPING_ADDRESS_MOCK_LIST.map((address) => ({ ...address }));
}

function parseAddressList(raw: string | null): ShippingAddress[] | null {
    if (raw === null) {
        return null;
    }

    try {
        const parsed: unknown = JSON.parse(raw);

        if (!Array.isArray(parsed)) {
            return null;
        }

        return sortShippingAddresses(
            withSingleDefaultAddress(parsed.filter(isShippingAddress)),
        );
    } catch {
        return null;
    }
}

function readStoredRaw(scope: string): string | null {
    const scopedKey = shippingAddressStorageKey(scope);
    const scopedRaw = window.localStorage.getItem(scopedKey);

    if (scopedRaw !== null) {
        return scopedRaw;
    }

    // 예전 공통 키에 남아 있으면 현재 회원 스코프로 옮긴다.
    const legacyRaw = window.localStorage.getItem(LEGACY_SHIPPING_ADDRESS_KEY);

    if (legacyRaw === null || scope === "guest") {
        return null;
    }

    window.localStorage.setItem(scopedKey, legacyRaw);
    window.localStorage.removeItem(LEGACY_SHIPPING_ADDRESS_KEY);

    return legacyRaw;
}

function readShippingAddressList(): ShippingAddress[] {
    const scope = getMemberScope();
    const raw = readStoredRaw(scope);

    if (cacheValid && cachedScope === scope && raw === cachedRaw) {
        return cachedList;
    }

    cachedScope = scope;
    cachedRaw = raw;
    cacheValid = true;

    const parsed = parseAddressList(raw);

    if (parsed) {
        cachedList = parsed;
        return cachedList;
    }

    // 키가 없으면 목업 시드로 시작하고, 깨진 값은 빈 목록으로 둔다.
    cachedList = raw === null ? sortShippingAddresses(cloneMockList()) : EMPTY_SHIPPING_ADDRESS_LIST;
    return cachedList;
}

function getServerShippingAddressList(): ShippingAddress[] {
    return EMPTY_SHIPPING_ADDRESS_LIST;
}

export function getShippingAddressList(): ShippingAddress[] {
    if (typeof window === "undefined") {
        return getServerShippingAddressList();
    }

    return readShippingAddressList();
}

export function saveShippingAddressList(addresses: ShippingAddress[]): void {
    if (typeof window === "undefined") {
        return;
    }

    const sorted = sortShippingAddresses(addresses);
    const scope = getMemberScope();

    window.localStorage.setItem(shippingAddressStorageKey(scope), JSON.stringify(sorted));
    window.localStorage.removeItem(LEGACY_SHIPPING_ADDRESS_KEY);
    cacheValid = false;
    emitShippingAddressChange();
}

export function useShippingAddressList(): ShippingAddress[] {
    return useSyncExternalStore(
        subscribeShippingAddress,
        readShippingAddressList,
        getServerShippingAddressList,
    );
}
