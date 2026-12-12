"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { listChatRooms } from "@/features/chat/api/ChatApi";
import chatMessagesJson from "@/features/chat/mocks/chatMessages.json";
import chatRoomsJson from "@/features/chat/mocks/chatRooms.json";
import {
    CHAT_PURCHASE_PHASE,
    CHAT_ROLE,
    CHAT_SYSTEM_CODE,
    type ChatAttachment,
    type ChatMessage,
    type ChatPurchasePhase,
    type ChatRole,
    type ChatRoom,
} from "@/features/chat/model/Chat";
import { PRODUCT_MOCK_LIST } from "@/features/product/mocks/ProductMock";

const CHAT_ROOM_LIST = chatRoomsJson as ChatRoom[];
const CHAT_MESSAGE_MAP = chatMessagesJson as Record<string, ChatMessage[]>;

const LEFT_ROOM_KEY_PREFIX = "respark-chat-left";
const MESSAGE_OVERRIDE_KEY_PREFIX = "respark-chat-messages";
const CREATED_ROOM_KEY_PREFIX = "respark-chat-rooms";
const TRADE_ROLE_KEY_PREFIX = "respark-chat-trade-role";
const TRADE_CHECKOUT_KEY_PREFIX = "respark-chat-trade-checkout";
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

function tradeRoleKey() {
    return `${TRADE_ROLE_KEY_PREFIX}:${getChatMemberScope()}`;
}

// 프로토타입용 역할 시뮬레이션. 방 기본 myRole 대신 구매자/판매자로 바꿔 확인한다.
export function getSimulatedChatTradeRole(): ChatRole | null {
    if (typeof window === "undefined") {
        return null;
    }

    const raw = window.localStorage.getItem(tradeRoleKey());

    if (raw === CHAT_ROLE.BUYER || raw === CHAT_ROLE.SELLER) {
        return raw;
    }

    return null;
}

export function setSimulatedChatTradeRole(role: ChatRole | null): void {
    if (typeof window === "undefined") {
        return;
    }

    if (!role) {
        window.localStorage.removeItem(tradeRoleKey());
    } else {
        window.localStorage.setItem(tradeRoleKey(), role);
    }

    emitChatChange();
}

function applySimulatedTradeRole(room: ChatRoom): ChatRoom {
    const simulated = getSimulatedChatTradeRole();

    if (!simulated || room.myRole === simulated) {
        return room;
    }

    return { ...room, myRole: simulated };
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

        return parsed && typeof parsed === "object"
            ? (parsed as Record<string, ChatMessage[]>)
            : {};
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
        .map(applySimulatedTradeRole)
        .sort((leftRoom, rightRoom) =>
            rightRoom.lastMessageAt.localeCompare(leftRoom.lastMessageAt),
        );
}

export function getChatRoomById(roomId: string): ChatRoom | null {
    const left = readLeftRoomIds();
    const room = getAllChatRooms().find((item) => item.id === roomId);

    if (!room || left.has(room.id)) {
        return null;
    }

    return applySimulatedTradeRole(withLatestMessage(room));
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
        window.localStorage.getItem(tradeRoleKey()) ?? "",
    ].join("\u0000");
}

export function useChatStoreSnapshot(): string {
    return useSyncExternalStore(subscribeChat, getChatStoreSnapshot, () => "server");
}

export function useUnreadChatCount(): number {
    const snapshot = useChatStoreSnapshot();
    const [apiCount, setApiCount] = useState<number | null>(null);

    useEffect(() => {
        let cancelled = false;

        void listChatRooms().then((result) => {
            if (cancelled) {
                return;
            }

            if (result.ok) {
                setApiCount(result.rooms.reduce((sum, room) => sum + room.unreadCount, 0));
                return;
            }

            setApiCount(null);
        });

        return () => {
            cancelled = true;
        };
    }, [snapshot]);

    if (apiCount !== null) {
        return apiCount;
    }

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

const TRADE_SYSTEM_CODE_SET = new Set<string>(Object.values(CHAT_SYSTEM_CODE));

export function isChatTradeSystemMessage(message: ChatMessage): boolean {
    return Boolean(message.systemCode && TRADE_SYSTEM_CODE_SET.has(message.systemCode));
}

// 실채팅(UUID) 방도 결제·승인 조회에 쓰이도록 상품 메타를 로컬에 기억한다.
export function rememberChatRoomForTrade(room: ChatRoom): void {
    const left = readLeftRoomIds();

    if (left.has(room.id)) {
        left.delete(room.id);
        saveLeftRoomIds(left);
    }

    upsertCreatedRoom({
        ...room,
        unreadCount: 0,
    });
}

export function getChatTradeOverlayMessages(roomId: string): ChatMessage[] {
    return getChatMessages(roomId).filter(isChatTradeSystemMessage);
}

// API 메시지 위에 구매·승인·결제 프로토타입 시스템 카드를 얹는다.
export function mergeChatMessagesWithTradeOverlay(
    baseMessages: ChatMessage[],
    roomId: string,
): ChatMessage[] {
    const tradeMessages = getChatTradeOverlayMessages(roomId);

    if (tradeMessages.length === 0) {
        return baseMessages;
    }

    const byId = new Map<string, ChatMessage>();

    for (const message of baseMessages) {
        byId.set(message.id, message);
    }

    for (const message of tradeMessages) {
        byId.set(message.id, message);
    }

    return [...byId.values()].sort((leftMessage, rightMessage) =>
        leftMessage.createdAt.localeCompare(rightMessage.createdAt),
    );
}

export function sendPurchaseRequestMessage(
    roomId: string,
    input: Pick<
        CreateProductChatRoomInput,
        "productId" | "productTitle" | "productImageUrl" | "productPrice"
    >,
    roomMeta?: ChatRoom,
): ChatMessage {
    if (roomMeta && roomMeta.id === roomId) {
        rememberChatRoomForTrade(roomMeta);
    }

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
            purchaseProductId: request.purchaseProductId,
            purchaseProductTitle: request.purchaseProductTitle,
            purchaseProductImageUrl: request.purchaseProductImageUrl,
            purchaseProductPrice: request.purchaseProductPrice,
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

type ChatTradeCheckoutRecord = ChatPurchaseCheckoutContext & {
    purchasePhase: ChatPurchasePhase;
    feeRatePercent?: number;
    feeAmount?: number;
    netAmount?: number;
};

function tradeCheckoutKey() {
    return `${TRADE_CHECKOUT_KEY_PREFIX}:${getChatMemberScope()}`;
}

function readTradeCheckoutMap(): Record<string, ChatTradeCheckoutRecord> {
    if (typeof window === "undefined") {
        return {};
    }

    try {
        const raw = window.localStorage.getItem(tradeCheckoutKey());
        const parsed = raw ? (JSON.parse(raw) as unknown) : {};

        return parsed && typeof parsed === "object"
            ? (parsed as Record<string, ChatTradeCheckoutRecord>)
            : {};
    } catch {
        return {};
    }
}

export function rememberChatTradeCheckout(
    purchaseId: string,
    record: ChatTradeCheckoutRecord,
): void {
    if (typeof window === "undefined") {
        return;
    }

    const key = purchaseId.trim();

    if (key === "") {
        return;
    }

    try {
        const map = readTradeCheckoutMap();
        map[key] = record;
        window.localStorage.setItem(tradeCheckoutKey(), JSON.stringify(map));
        emitChatChange();
    } catch {
        // 결제 스냅샷 저장 실패는 신청·승인 흐름을 막지 않는다.
    }
}

function readChatTradeCheckout(purchaseId: string): ChatTradeCheckoutRecord | null {
    const key = purchaseId.trim();

    if (key === "") {
        return null;
    }

    return readTradeCheckoutMap()[key] ?? null;
}

// purchase-${productId}-${Date.now()} 형식에서 상품 ID를 읽는다.
// 뒤 숫자가 짧은 mock ID(purchase-lego-1)와 구분하려고 타임스탬프 길이를 본다.
function parseProductIdFromPurchaseId(purchaseId: string): string | null {
    const match = /^purchase-(.+)-(\d{10,})$/.exec(purchaseId.trim());

    return match?.[1] ?? null;
}

function parsePurchaseRequestContent(content: string): { title: string; price: number } | null {
    // Intl currency 출력($1,200.00)의 천 단위 구분자를 허용한다.
    const match = /^(.+) · \$([0-9,]+(?:\.[0-9]+)?)\s+구매를 신청합니다/.exec(content.trim());

    if (!match) {
        return null;
    }

    const title = match[1]?.trim() ?? "";
    const price = Number((match[2] ?? "").replace(/,/g, ""));

    if (title === "" || Number.isNaN(price)) {
        return null;
    }

    return { title, price };
}

function hasStoredPurchaseSnapshot(request: ChatMessage): boolean {
    return (
        Boolean(request.purchaseProductId?.trim()) &&
        Boolean(request.purchaseProductTitle?.trim()) &&
        typeof request.purchaseProductPrice === "number" &&
        !Number.isNaN(request.purchaseProductPrice)
    );
}

function resolvePurchaseProductSnapshot(
    request: ChatMessage,
    room: ChatRoom,
): Omit<ChatPurchaseCheckoutContext, "roomId"> | null {
    if (hasStoredPurchaseSnapshot(request)) {
        return {
            productId: request.purchaseProductId!.trim(),
            productTitle: request.purchaseProductTitle!.trim(),
            // 이미지 URL은 미디어 호스트에 따라 비어 있을 수 있어 필수로 보지 않는다.
            productImageUrl: request.purchaseProductImageUrl?.trim() ?? "",
            productPrice: request.purchaseProductPrice as number,
        };
    }

    const purchaseId = request.purchaseId?.trim() ?? "";
    const fromContent = parsePurchaseRequestContent(request.content);
    let productId =
        request.purchaseProductId?.trim() || parseProductIdFromPurchaseId(purchaseId) || "";

    // 구매 ID로 상품을 못 찾으면, 신청 본문 제목이 방 상품과 같을 때만 방 정보로 보완한다.
    if (productId === "" && fromContent && fromContent.title === room.productTitle.trim()) {
        productId = room.productId;
    }

    if (productId === "") {
        return null;
    }

    const mock = PRODUCT_MOCK_LIST.find((product) => product.id === productId);
    const fromRoom =
        room.productId === productId
            ? {
                  title: room.productTitle,
                  price: room.productPrice,
                  imageUrl: room.productImageUrl,
              }
            : null;

    // 가격·제목은 저장된 스냅샷 → 신청 본문 → 목업/방 대체 데이터 순으로 복원한다.
    const productTitle =
        request.purchaseProductTitle?.trim() ||
        fromContent?.title ||
        mock?.title ||
        fromRoom?.title ||
        "";
    const productPrice =
        typeof request.purchaseProductPrice === "number" &&
        !Number.isNaN(request.purchaseProductPrice)
            ? request.purchaseProductPrice
            : (fromContent?.price ?? mock?.price ?? fromRoom?.price);
    const productImageUrl =
        request.purchaseProductImageUrl?.trim() || mock?.imageUrl || fromRoom?.imageUrl || "";

    if (productTitle === "" || typeof productPrice !== "number" || Number.isNaN(productPrice)) {
        return null;
    }

    return {
        productId,
        productTitle,
        productImageUrl,
        productPrice,
    };
}

function persistPurchaseProductSnapshot(
    roomId: string,
    purchaseId: string,
    snapshot: Omit<ChatPurchaseCheckoutContext, "roomId">,
): void {
    const messages = getChatMessages(roomId);
    let changed = false;
    const next = messages.map((message) => {
        if (
            message.purchaseId !== purchaseId ||
            message.systemCode !== CHAT_SYSTEM_CODE.PURCHASE_REQUEST
        ) {
            return message;
        }

        if (hasStoredPurchaseSnapshot(message)) {
            return message;
        }

        changed = true;

        return {
            ...message,
            purchaseProductId: snapshot.productId,
            purchaseProductTitle: snapshot.productTitle,
            purchaseProductImageUrl: snapshot.productImageUrl,
            purchaseProductPrice: snapshot.productPrice,
        };
    });

    if (!changed) {
        return;
    }

    const overrides = readMessageOverrides();
    overrides[roomId] = next;
    saveMessageOverrides(overrides);
}

function resolveSnapshotWithoutRoom(
    request: ChatMessage,
): Omit<ChatPurchaseCheckoutContext, "roomId"> | null {
    if (hasStoredPurchaseSnapshot(request)) {
        return {
            productId: request.purchaseProductId!.trim(),
            productTitle: request.purchaseProductTitle!.trim(),
            productImageUrl: request.purchaseProductImageUrl?.trim() ?? "",
            productPrice: request.purchaseProductPrice as number,
        };
    }

    const purchaseId = request.purchaseId?.trim() ?? "";
    const fromContent = parsePurchaseRequestContent(request.content);
    const productId =
        request.purchaseProductId?.trim() || parseProductIdFromPurchaseId(purchaseId) || "";

    if (productId === "" || !fromContent) {
        return null;
    }

    const mock = PRODUCT_MOCK_LIST.find((product) => product.id === productId);

    return {
        productId,
        productTitle: request.purchaseProductTitle?.trim() || fromContent.title,
        productImageUrl: request.purchaseProductImageUrl?.trim() || mock?.imageUrl || "",
        productPrice:
            typeof request.purchaseProductPrice === "number" &&
            !Number.isNaN(request.purchaseProductPrice)
                ? request.purchaseProductPrice
                : fromContent.price,
    };
}

function lookupChatPurchaseCheckoutContext(purchaseId: string): {
    roomId: string;
    request: ChatMessage;
    snapshot: Omit<ChatPurchaseCheckoutContext, "roomId">;
} | null {
    const trimmedPurchaseId = purchaseId.trim();

    if (!trimmedPurchaseId) {
        return null;
    }

    const left = readLeftRoomIds();
    const stored = readChatTradeCheckout(trimmedPurchaseId);

    if (
        stored &&
        stored.roomId.trim() !== "" &&
        stored.productId.trim() !== "" &&
        stored.productTitle.trim() !== "" &&
        typeof stored.productPrice === "number" &&
        !Number.isNaN(stored.productPrice) &&
        !left.has(stored.roomId)
    ) {
        return {
            roomId: stored.roomId,
            request: {
                id: `trade-${trimmedPurchaseId}`,
                roomId: stored.roomId,
                sender: "system",
                content: "",
                createdAt: "",
                purchaseId: trimmedPurchaseId,
                purchasePhase: stored.purchasePhase,
                purchaseProductId: stored.productId,
                purchaseProductTitle: stored.productTitle,
                purchaseProductImageUrl: stored.productImageUrl,
                purchaseProductPrice: stored.productPrice,
            },
            snapshot: {
                productId: stored.productId,
                productTitle: stored.productTitle,
                productImageUrl: stored.productImageUrl,
                productPrice: stored.productPrice,
            },
        };
    }
    const seenRoomIds = new Set<string>();

    for (const room of getAllChatRooms()) {
        seenRoomIds.add(room.id);

        // getChatRoomById와 같이 퇴장한 방은 결제·체크아웃에 쓰지 않는다.
        const viewed = applySimulatedTradeRole(room);

        if (left.has(room.id) || viewed.myRole !== CHAT_ROLE.BUYER) {
            continue;
        }

        const request = getChatTradeOverlayMessages(room.id).find(
            (message) =>
                message.purchaseId === trimmedPurchaseId &&
                message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REQUEST,
        );

        if (!request) {
            continue;
        }

        const snapshot = resolvePurchaseProductSnapshot(request, room);

        if (!snapshot) {
            continue;
        }

        return {
            roomId: room.id,
            request,
            snapshot,
        };
    }

    // 실채팅 UUID 방: 방 메타가 없어도 구매 신청 스냅샷만으로 체크아웃을 연다.
    for (const roomId of Object.keys(readMessageOverrides())) {
        if (seenRoomIds.has(roomId) || left.has(roomId)) {
            continue;
        }

        const request = getChatTradeOverlayMessages(roomId).find(
            (message) =>
                message.purchaseId === trimmedPurchaseId &&
                message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REQUEST,
        );

        if (!request) {
            continue;
        }

        const snapshot = resolveSnapshotWithoutRoom(request);

        if (!snapshot) {
            continue;
        }

        return {
            roomId,
            request,
            snapshot,
        };
    }

    return null;
}

// 구매자 방의 구매 신청에 묶인 상품 스냅샷을 결제 화면에 넘긴다.
// 예전 localStorage 메시지에는 스냅샷이 없을 수 있어 구매 ID·본문·목업으로 보완한다.
export function findChatPurchaseCheckoutContext(
    purchaseId: string,
): ChatPurchaseCheckoutContext | null {
    const found = lookupChatPurchaseCheckoutContext(purchaseId);

    if (!found) {
        return null;
    }

    if (!hasStoredPurchaseSnapshot(found.request)) {
        persistPurchaseProductSnapshot(found.roomId, purchaseId.trim(), found.snapshot);
    }

    return {
        roomId: found.roomId,
        ...found.snapshot,
    };
}

export function canOpenChatPurchaseCheckout(purchaseId: string): boolean {
    // 화면 렌더에서는 저장하지 않고 조회만 한다.
    return lookupChatPurchaseCheckoutContext(purchaseId) !== null;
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

    if (readLeftRoomIds().has(trimmedRoomId)) {
        return null;
    }

    const room = getChatRoomById(trimmedRoomId);

    // 실채팅 UUID는 로컬 방 메타가 없을 수 있어, 구매자 역할일 때만 막는다.
    if (room && room.myRole !== CHAT_ROLE.BUYER) {
        return null;
    }

    const paymentRequest = getChatTradeOverlayMessages(trimmedRoomId).find(
        (message) =>
            message.purchaseId === trimmedPurchaseId &&
            message.systemCode === CHAT_SYSTEM_CODE.PAYMENT_REQUEST,
    );

    if (paymentRequest?.purchasePhase) {
        return paymentRequest.purchasePhase;
    }

    return readChatTradeCheckout(trimmedPurchaseId)?.purchasePhase ?? null;
}

// 결제 완료 후: 구매자 방의 ACCEPTED 결제 요청만 PAID로 바꾸고 배송 준비 메시지를 남긴다.
export function completePurchasePayment(roomId: string, purchaseId: string): ChatMessage[] | null {
    const trimmedRoomId = roomId.trim();
    const trimmedPurchaseId = purchaseId.trim();

    if (!trimmedRoomId || !trimmedPurchaseId) {
        return null;
    }

    // 퇴장한 방에서는 결제 상태를 바꾸지 않는다.
    if (readLeftRoomIds().has(trimmedRoomId)) {
        return null;
    }

    const room = getChatRoomById(trimmedRoomId);

    if (room && room.myRole !== CHAT_ROLE.BUYER) {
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
