"use client";

import { useMemo, useSyncExternalStore } from "react";
import { getChatHref } from "@/features/chat/model/Chat";
import {
    NOTIFICATION_INBOX_LIMIT,
    NOTIFICATION_KIND,
    type NotificationItem,
    type NotificationKind,
} from "@/features/notification/model/Notification";

const NOTIFICATION_KEY_PREFIX = "respark-notifications";
const MEMBER_SESSION_KEY = "respark-member";
const EMPTY_LIST: NotificationItem[] = [];
const listeners = new Set<() => void>();
// 알림 API 연동 전 기본 목록은 비운다. 이전에 심어 둔 목업 ID만 정리한다.
const SEEDED_MOCK_NOTIFICATION_ID_SET = new Set(["noti-chat-1", "noti-price-1", "noti-chat-2"]);

// 목업·이전 시드가 /chat만 가리킬 때 해당 채팅방으로 보정한다.
const CHAT_ROOM_BY_NOTIFICATION_ID: Record<string, string> = {
    "noti-chat-1": "room-hinata",
    "noti-chat-2": "room-pokemon",
};

// favorites 화면이 없는 브랜치에서도 404가 나지 않게 상품 상세로 보정한다.
const PRICE_DROP_PRODUCT_BY_NOTIFICATION_ID: Record<string, string> = {
    "noti-price-1": "hq-hinata-nendo",
};

let cachedRaw: string | null = null;
let cachedScope = "";
let cachedList: NotificationItem[] = EMPTY_LIST;
let cacheValid = false;

function emitNotificationChange() {
    listeners.forEach((listener) => listener());
}

function subscribeNotification(onStoreChange: () => void) {
    listeners.add(onStoreChange);

    function onStorage(event: StorageEvent) {
        if (
            event.key === MEMBER_SESSION_KEY ||
            event.key?.startsWith(`${NOTIFICATION_KEY_PREFIX}:`) ||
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

function getNotificationMemberScope(): string {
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

function notificationStorageKey(scope = getNotificationMemberScope()): string {
    return `${NOTIFICATION_KEY_PREFIX}:${scope}`;
}

function isNotificationKind(value: unknown): value is NotificationKind {
    return value === NOTIFICATION_KIND.CHAT || value === NOTIFICATION_KIND.PRICE_DROP;
}

function toNotificationItem(value: unknown): NotificationItem | undefined {
    if (!value || typeof value !== "object") {
        return undefined;
    }

    const item = value as Partial<NotificationItem>;

    if (
        typeof item.id !== "string" ||
        item.id.trim() === "" ||
        !isNotificationKind(item.kind) ||
        typeof item.title !== "string" ||
        typeof item.message !== "string" ||
        typeof item.createdAt !== "string" ||
        typeof item.read !== "boolean"
    ) {
        return undefined;
    }

    return normalizeNotificationHref({
        id: item.id.trim(),
        kind: item.kind,
        title: item.title,
        message: item.message,
        createdAt: item.createdAt,
        read: item.read,
        href: typeof item.href === "string" ? item.href : undefined,
    });
}

function normalizeChatNotificationHref(item: NotificationItem): NotificationItem {
    if (item.kind !== NOTIFICATION_KIND.CHAT) {
        return item;
    }

    const href = item.href?.trim();
    const hasRoomHref = Boolean(href && href.startsWith("/chat/") && href !== "/chat/");

    if (hasRoomHref) {
        return item;
    }

    const roomId = CHAT_ROOM_BY_NOTIFICATION_ID[item.id];

    if (!roomId) {
        return item;
    }

    return {
        ...item,
        href: getChatHref(roomId),
    };
}

function normalizePriceDropNotificationHref(item: NotificationItem): NotificationItem {
    if (item.kind !== NOTIFICATION_KIND.PRICE_DROP) {
        return item;
    }

    const href = item.href?.trim();
    const hasProductHref = Boolean(href && href.startsWith("/products/"));

    if (hasProductHref) {
        return item;
    }

    const productId = PRICE_DROP_PRODUCT_BY_NOTIFICATION_ID[item.id];

    if (!productId) {
        return item;
    }

    return {
        ...item,
        href: `/products/${productId}`,
    };
}

function normalizeNotificationHref(item: NotificationItem): NotificationItem {
    return normalizePriceDropNotificationHref(normalizeChatNotificationHref(item));
}

function sortByNewest(list: NotificationItem[]): NotificationItem[] {
    return [...list].sort(
        (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
    );
}

function trimToLimit(list: NotificationItem[]): NotificationItem[] {
    return sortByNewest(list).slice(0, NOTIFICATION_INBOX_LIMIT);
}

function dropSeededMockNotifications(list: NotificationItem[]): NotificationItem[] {
    return list.filter((item) => !SEEDED_MOCK_NOTIFICATION_ID_SET.has(item.id));
}

function writeNotifications(list: NotificationItem[]) {
    const next = trimToLimit(list);

    window.localStorage.setItem(notificationStorageKey(), JSON.stringify(next));
    cacheValid = false;
    emitNotificationChange();
}

function readNotifications(): NotificationItem[] {
    const scope = getNotificationMemberScope();
    const raw = window.localStorage.getItem(notificationStorageKey(scope));

    if (cacheValid && raw === cachedRaw && scope === cachedScope) {
        return cachedList;
    }

    cachedRaw = raw;
    cachedScope = scope;
    cacheValid = true;

    if (!raw) {
        window.localStorage.setItem(notificationStorageKey(scope), JSON.stringify(EMPTY_LIST));
        cachedRaw = window.localStorage.getItem(notificationStorageKey(scope));
        cachedList = EMPTY_LIST;
        return cachedList;
    }

    try {
        const parsed = JSON.parse(raw) as unknown;

        if (!Array.isArray(parsed)) {
            cachedList = EMPTY_LIST;
            return cachedList;
        }

        const items = parsed
            .map((item) => toNotificationItem(item))
            .filter((item): item is NotificationItem => Boolean(item));
        const visibleItems = trimToLimit(dropSeededMockNotifications(items));

        if (visibleItems.length !== items.length) {
            window.localStorage.setItem(
                notificationStorageKey(scope),
                JSON.stringify(visibleItems),
            );
            cachedRaw = window.localStorage.getItem(notificationStorageKey(scope));
        }

        cachedList = visibleItems;
    } catch {
        cachedList = EMPTY_LIST;
    }

    return cachedList;
}

function getNotificationStoreSnapshot(): string {
    if (typeof window === "undefined") {
        return "server";
    }

    const scope = getNotificationMemberScope();

    return `${scope}\u0000${window.localStorage.getItem(notificationStorageKey(scope)) ?? ""}`;
}

function getServerNotificationSnapshot(): string {
    return "server";
}

export function useNotificationList(): NotificationItem[] {
    const snapshot = useSyncExternalStore(
        subscribeNotification,
        getNotificationStoreSnapshot,
        getServerNotificationSnapshot,
    );

    return useMemo(() => {
        void snapshot;

        if (typeof window === "undefined") {
            return EMPTY_LIST;
        }

        return readNotifications();
    }, [snapshot]);
}

export function useUnreadNotificationCount(): number {
    const list = useNotificationList();

    return useMemo(() => list.filter((item) => !item.read).length, [list]);
}

export function markNotificationRead(notificationId: string) {
    const current = readNotifications();
    const next = current.map((item) =>
        item.id === notificationId ? { ...item, read: true } : item,
    );

    writeNotifications(next);
}

export function markAllNotificationsRead() {
    const current = readNotifications();
    const next = current.map((item) => ({ ...item, read: true }));

    writeNotifications(next);
}

export function deleteNotification(notificationId: string) {
    const current = readNotifications();
    const next = current.filter((item) => item.id !== notificationId);

    writeNotifications(next);
}

export function deleteAllNotifications() {
    writeNotifications([]);
}
