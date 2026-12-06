"use client";

import { useSyncExternalStore } from "react";
import chatMessagesJson from "@/features/chat/mocks/chatMessages.json";
import chatRoomsJson from "@/features/chat/mocks/chatRooms.json";
import {
    CHAT_PURCHASE_PHASE,
    CHAT_ROLE,
    CHAT_SYSTEM_CODE,
    type ChatAttachment,
    type ChatMessage,
    type ChatPurchasePhase,
    type ChatRoom,
} from "@/features/chat/model/Chat";

const CHAT_ROOM_LIST = chatRoomsJson as ChatRoom[];
const CHAT_MESSAGE_MAP = chatMessagesJson as Record<string, ChatMessage[]>;

const LEFT_ROOM_KEY_PREFIX = "respark-chat-left";
const MESSAGE_OVERRIDE_KEY_PREFIX = "respark-chat-messages";
const CREATED_ROOM_KEY_PREFIX = "respark-chat-rooms";
const MEMBER_SESSION_KEY = "respark-member";
const chatListeners = new Set<() => void>();

function emitChatChange() {
    chatListeners.forEach((listener) => listener());
}

function subscribeChat(onStoreChange: () => void) {
    chatListeners.add(onStoreChange);

    function onStorage(event: StorageEvent) {
        if (
            event.key === MEMBER_SESSION_KEY ||
            event.key?.startsWith("respark-chat-") ||
            event.key === null
        ) {
            onStoreChange();
        }
    }

    window.addEventListener("storage", onStorage);

    return () => {
        chatListeners.delete(onStoreChange);
        window.removeEventListener("storage", onStorage);
    };
}

function getChatMemberScope(): string {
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

function leftRoomKey() {
    return `${LEFT_ROOM_KEY_PREFIX}:${getChatMemberScope()}`;
}

function messageOverrideKey() {
    return `${MESSAGE_OVERRIDE_KEY_PREFIX}:${getChatMemberScope()}`;
}

function createdRoomKey() {
    return `${CREATED_ROOM_KEY_PREFIX}:${getChatMemberScope()}`;
}

export type CreateProductChatRoomInput = {
    productId: string;
    productTitle: string;
    productImageUrl: string;
    productPrice: number;
    productStatus: string;
    sellerId: string;
    sellerName: string;
    sellerHandle: string;
};

function readLeftRoomIds(): Set<string> {
    if (typeof window === "undefined") {
        return new Set();
    }

    try {
        const raw = window.localStorage.getItem(leftRoomKey());
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];

        return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
    } catch {
        return new Set();
    }
}

function saveLeftRoomIds(ids: Set<string>) {
    window.localStorage.setItem(leftRoomKey(), JSON.stringify([...ids]));
    emitChatChange();
}

function readMessageOverrides(): Record<string, ChatMessage[]> {
    if (typeof window === "undefined") {
        return {};
    }

    try {
        const raw = window.localStorage.getItem(messageOverrideKey());
        const parsed = raw ? (JSON.parse(raw) as unknown) : {};

        return parsed && typeof parsed === "object" ? (parsed as Record<string, ChatMessage[]>) : {};
    } catch {
        return {};
    }
}

function saveMessageOverrides(overrides: Record<string, ChatMessage[]>) {
    window.localStorage.setItem(messageOverrideKey(), JSON.stringify(overrides));
    emitChatChange();
}

function readCreatedRooms(): ChatRoom[] {
    if (typeof window === "undefined") {
        return [];
    }

    try {
        const raw = window.localStorage.getItem(createdRoomKey());
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];

        return Array.isArray(parsed) ? (parsed as ChatRoom[]) : [];
    } catch {
        return [];
    }
}

function saveCreatedRooms(rooms: ChatRoom[]) {
    window.localStorage.setItem(createdRoomKey(), JSON.stringify(rooms));
    emitChatChange();
}

function formatNow(): string {
    const date = new Date();
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const hh = String(date.getHours()).padStart(2, "0");
    const mi = String(date.getMinutes()).padStart(2, "0");

    return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;
}

function withLatestMessage(room: ChatRoom): ChatRoom {
    const messages = getChatMessages(room.id);
    const last = messages[messages.length - 1];

    if (!last) {
        return room;
    }

    return {
        ...room,
        lastMessage: last.content,
        lastMessageAt: last.createdAt,
    };
}

function getAllChatRooms(): ChatRoom[] {
    const created = readCreatedRooms();
    const byId = new Map<string, ChatRoom>();

    for (const room of CHAT_ROOM_LIST) {
        byId.set(room.id, room);
    }

    for (const room of created) {
        byId.set(room.id, room);
    }

    return [...byId.values()];
}

export function getChatRoomList(activeRoomId?: string): ChatRoom[] {
    const left = readLeftRoomIds();

    return getAllChatRooms()
        .filter((room) => !left.has(room.id))
        .filter((room) => {
            // 명세: 메시지 없는 방은 목록 미노출. 현재 연 방은 예외로 보여 준다.
            if (activeRoomId && room.id === activeRoomId) {
                return true;
            }

            return getChatMessages(room.id).length > 0;
        })
        .map(withLatestMessage)
        .sort((leftRoom, rightRoom) => rightRoom.lastMessageAt.localeCompare(leftRoom.lastMessageAt));
}

export function getChatRoomById(roomId: string): ChatRoom | null {
    const left = readLeftRoomIds();
    const room = getAllChatRooms().find((item) => item.id === roomId);

    if (!room || left.has(room.id)) {
        return null;
    }

    return withLatestMessage(room);
}

export function getUnreadChatCount(): number {
    return getChatRoomList().reduce((sum, room) => sum + Math.max(0, room.unreadCount), 0);
}

export function markChatRoomAsRead(roomId: string) {
    const room = getAllChatRooms().find((item) => item.id === roomId);

    if (!room || room.unreadCount === 0) {
        return;
    }

    upsertCreatedRoom({ ...room, unreadCount: 0 });
}

function getChatStoreSnapshot(): string {
    if (typeof window === "undefined") {
        return "server";
    }

    const scope = getChatMemberScope();

    return [
        scope,
        window.localStorage.getItem(leftRoomKey()) ?? "",
        window.localStorage.getItem(messageOverrideKey()) ?? "",
        window.localStorage.getItem(createdRoomKey()) ?? "",
    ].join("\u0000");
}

export function useChatStoreSnapshot(): string {
    return useSyncExternalStore(subscribeChat, getChatStoreSnapshot, () => "server");
}

export function useUnreadChatCount(): number {
    const snapshot = useChatStoreSnapshot();

    void snapshot;

    return getUnreadChatCount();
}

function isSameSellerRoom(room: ChatRoom, input: CreateProductChatRoomInput): boolean {
    if (room.myRole !== CHAT_ROLE.BUYER) {
        return false;
    }

    // 양쪽에 판매자 ID가 있으면 ID만으로 판정한다.
    if (room.sellerId && input.sellerId) {
        return room.sellerId === input.sellerId;
    }

    // ID가 없는 목업 데이터만 고유 핸들로 비교한다.
    if (room.peerHandle && input.sellerHandle) {
        return room.peerHandle === input.sellerHandle;
    }

    return false;
}

function upsertCreatedRoom(room: ChatRoom) {
    const rooms = readCreatedRooms().filter((item) => item.id !== room.id);
    rooms.push(room);
    saveCreatedRooms(rooms);
}

function applyProductToRoom(room: ChatRoom, input: CreateProductChatRoomInput): ChatRoom {
    return {
        ...room,
        productId: input.productId,
        productTitle: input.productTitle,
        productImageUrl: input.productImageUrl,
        productPrice: input.productPrice,
        productStatus: input.productStatus,
        sellerId: input.sellerId,
        peerName: input.sellerName,
        peerHandle: input.sellerHandle,
    };
}

export function openOrCreateProductChatRoom(input: CreateProductChatRoomInput): ChatRoom {
    const left = readLeftRoomIds();
    const existing = getAllChatRooms().find(
        (room) => isSameSellerRoom(room, input) && !left.has(room.id),
    );

    if (existing) {
        const updated = applyProductToRoom(existing, input);
        upsertCreatedRoom(updated);

        return withLatestMessage(updated);
    }

    const leftExisting = getAllChatRooms().find((room) => isSameSellerRoom(room, input));

    if (leftExisting && left.has(leftExisting.id)) {
        left.delete(leftExisting.id);
        saveLeftRoomIds(left);

        const restored = applyProductToRoom(leftExisting, input);
        upsertCreatedRoom(restored);

        return withLatestMessage(restored);
    }

    const created: ChatRoom = {
        id: `room-seller-${input.sellerId || input.productId}`,
        productId: input.productId,
        productTitle: input.productTitle,
        productImageUrl: input.productImageUrl,
        productPrice: input.productPrice,
        productStatus: input.productStatus,
        sellerId: input.sellerId,
        peerName: input.sellerName,
        peerHandle: input.sellerHandle,
        myRole: CHAT_ROLE.BUYER,
        lastMessage: "메시지를 보내면 대화가 시작돼요.",
        lastMessageAt: formatNow(),
        unreadCount: 0,
    };

    upsertCreatedRoom(created);

    return created;
}

export function sendPurchaseRequestMessage(
    roomId: string,
    input: Pick<
        CreateProductChatRoomInput,
        "productId" | "productTitle" | "productImageUrl" | "productPrice"
    >,
): ChatMessage {
    const priceLabel = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
    }).format(input.productPrice);

    const next: ChatMessage = {
        id: `msg-purchase-${Date.now()}`,
        roomId,
        sender: "system",
        content: `${input.productTitle} · ${priceLabel} 구매를 신청합니다. 판매 승인을 부탁드려요.`,
        createdAt: formatNow(),
        systemCode: CHAT_SYSTEM_CODE.PURCHASE_REQUEST,
        purchaseId: `purchase-${input.productId}-${Date.now()}`,
        purchasePhase: CHAT_PURCHASE_PHASE.AWAITING_ACCEPT,
        purchaseProductId: input.productId,
        purchaseProductTitle: input.productTitle,
        purchaseProductImageUrl: input.productImageUrl,
        purchaseProductPrice: input.productPrice,
    };

    const overrides = readMessageOverrides();
    overrides[roomId] = [...getChatMessages(roomId), next];
    saveMessageOverrides(overrides);

    return next;
}

export function getChatMessages(roomId: string): ChatMessage[] {
    const overrides = readMessageOverrides();

    if (overrides[roomId]) {
        return overrides[roomId];
    }

    return [...(CHAT_MESSAGE_MAP[roomId] ?? [])];
}

export function leaveChatRoom(roomId: string) {
    const left = readLeftRoomIds();
    left.add(roomId);
    saveLeftRoomIds(left);
}

export function sendChatMessage(
    roomId: string,
    content: string,
    attachments: ChatAttachment[] = [],
): ChatMessage {
    const messages = getChatMessages(roomId);
    const next: ChatMessage = {
        id: `msg-local-${Date.now()}`,
        roomId,
        sender: "me",
        content: content.trim() || (attachments.length > 0 ? "(첨부 파일)" : ""),
        createdAt: formatNow(),
        attachments: attachments.length > 0 ? attachments : undefined,
    };
    const overrides = readMessageOverrides();
    overrides[roomId] = [...messages, next];
    saveMessageOverrides(overrides);

    return next;
}

export function updatePurchasePhase(
    roomId: string,
    purchaseId: string,
    phase: ChatPurchasePhase,
): ChatMessage[] | null {
    const current = getChatMessages(roomId);
    const request = current.find(
        (message) =>
            message.purchaseId === purchaseId &&
            message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REQUEST,
    );

    if (!request || request.purchasePhase !== CHAT_PURCHASE_PHASE.AWAITING_ACCEPT) {
        return null;
    }

    const messages = current.map((message) => {
        if (message.purchaseId !== purchaseId) {
            return message;
        }

        if (message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REQUEST) {
            return { ...message, purchasePhase: phase };
        }

        return message;
    });

    const extras: ChatMessage[] = [];

    if (phase === CHAT_PURCHASE_PHASE.REJECTED) {
        extras.push({
            id: `msg-sys-reject-${Date.now()}`,
            roomId,
            sender: "system",
            content: "판매자가 구매 신청을 거절했습니다. 상품은 판매중으로 유지됩니다.",
            createdAt: formatNow(),
            systemCode: CHAT_SYSTEM_CODE.PURCHASE_REJECTED,
            purchaseId,
            purchasePhase: phase,
        });
    }

    if (phase === CHAT_PURCHASE_PHASE.ACCEPTED) {
        extras.push({
            id: `msg-sys-pay-${Date.now()}`,
            roomId,
            sender: "system",
            content: "판매자가 구매를 승인했어요. 결제를 진행해 주세요.",
            createdAt: formatNow(),
            systemCode: CHAT_SYSTEM_CODE.PAYMENT_REQUEST,
            purchaseId,
            purchasePhase: phase,
        });
    }

    const next = [...messages, ...extras];
    const overrides = readMessageOverrides();
    overrides[roomId] = next;
    saveMessageOverrides(overrides);

    return next;
}

export type ChatPurchaseCheckoutContext = {
    roomId: string;
    productId: string;
    productTitle: string;
    productImageUrl: string;
    productPrice: number;
};

function readPurchaseProductSnapshot(
    request: ChatMessage,
): Omit<ChatPurchaseCheckoutContext, "roomId"> | null {
    const productId = request.purchaseProductId?.trim() ?? "";
    const productTitle = request.purchaseProductTitle?.trim() ?? "";
    const productImageUrl = request.purchaseProductImageUrl?.trim() ?? "";
    const productPrice = request.purchaseProductPrice;

    if (
        productId === "" ||
        productTitle === "" ||
        productImageUrl === "" ||
        typeof productPrice !== "number" ||
        Number.isNaN(productPrice)
    ) {
        return null;
    }

    return {
        productId,
        productTitle,
        productImageUrl,
        productPrice,
    };
}

// 구매자 방의 구매 신청 메시지에 묶인 상품 스냅샷만 결제 화면에 넘긴다.
export function findChatPurchaseCheckoutContext(
    purchaseId: string,
): ChatPurchaseCheckoutContext | null {
    const trimmedPurchaseId = purchaseId.trim();

    if (!trimmedPurchaseId) {
        return null;
    }

    for (const room of getAllChatRooms()) {
        if (room.myRole !== CHAT_ROLE.BUYER) {
            continue;
        }

        const request = getChatMessages(room.id).find(
            (message) =>
                message.purchaseId === trimmedPurchaseId &&
                message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REQUEST,
        );

        if (!request) {
            continue;
        }

        const snapshot = readPurchaseProductSnapshot(request);

        if (!snapshot) {
            continue;
        }

        return {
            roomId: room.id,
            ...snapshot,
        };
    }

    return null;
}

export function getChatPurchasePaymentPhase(
    roomId: string,
    purchaseId: string,
): ChatPurchasePhase | null {
    const trimmedRoomId = roomId.trim();
    const trimmedPurchaseId = purchaseId.trim();

    if (!trimmedRoomId || !trimmedPurchaseId) {
        return null;
    }

    const room = getAllChatRooms().find((item) => item.id === trimmedRoomId);

    if (!room || room.myRole !== CHAT_ROLE.BUYER) {
        return null;
    }

    const paymentRequest = getChatMessages(trimmedRoomId).find(
        (message) =>
            message.purchaseId === trimmedPurchaseId &&
            message.systemCode === CHAT_SYSTEM_CODE.PAYMENT_REQUEST,
    );

    return paymentRequest?.purchasePhase ?? null;
}

// 결제 완료 후: 구매자 방의 ACCEPTED 결제 요청만 PAID로 바꾸고 배송 준비 메시지를 남긴다.
export function completePurchasePayment(
    roomId: string,
    purchaseId: string,
): ChatMessage[] | null {
    const trimmedRoomId = roomId.trim();
    const trimmedPurchaseId = purchaseId.trim();

    if (!trimmedRoomId || !trimmedPurchaseId) {
        return null;
    }

    const room = getAllChatRooms().find((item) => item.id === trimmedRoomId);

    if (!room || room.myRole !== CHAT_ROLE.BUYER) {
        return null;
    }

    const current = getChatMessages(trimmedRoomId);
    const paymentRequest = current.find(
        (message) =>
            message.purchaseId === trimmedPurchaseId &&
            message.systemCode === CHAT_SYSTEM_CODE.PAYMENT_REQUEST,
    );

    if (!paymentRequest) {
        return null;
    }

    // 이미 완료된 구매는 메시지를 추가하지 않고 현재 목록을 그대로 반환한다.
    if (paymentRequest.purchasePhase === CHAT_PURCHASE_PHASE.PAID) {
        return current;
    }

    if (paymentRequest.purchasePhase !== CHAT_PURCHASE_PHASE.ACCEPTED) {
        return null;
    }

    const messages = current.map((message) => {
        if (message.purchaseId !== trimmedPurchaseId) {
            return message;
        }

        return { ...message, purchasePhase: CHAT_PURCHASE_PHASE.PAID };
    });

    const next: ChatMessage[] = [
        ...messages,
        {
            id: `msg-sys-paid-${Date.now()}`,
            roomId: trimmedRoomId,
            sender: "system",
            content: "결제가 완료되었어요. 판매자는 배송을 준비해 주세요.",
            createdAt: formatNow(),
            systemCode: CHAT_SYSTEM_CODE.PAYMENT_COMPLETED,
            purchaseId: trimmedPurchaseId,
            purchasePhase: CHAT_PURCHASE_PHASE.PAID,
        },
    ];

    const overrides = readMessageOverrides();
    overrides[trimmedRoomId] = next;
    saveMessageOverrides(overrides);

    return next;
}

export function translateChatMessage(content: string): string {
    return `[번역] ${content}`;
}
