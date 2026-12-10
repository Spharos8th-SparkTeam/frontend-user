"use server";

import {
    clearAuthSession,
    readAuthAccessToken,
    readAuthMemberSession,
    readAuthorizedMemberId,
} from "@/features/auth/api/AuthSessionCookie";
import { issueGatewayInternalToken } from "@/features/auth/api/GatewayInternalToken";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import {
    CHAT_ROLE,
    CHAT_SYSTEM_CODE,
    type ChatMessage,
    type ChatPurchasePhase,
    type ChatRole,
    type ChatRoom,
    type ChatSystemCode,
} from "@/features/chat/model/Chat";
import {
    isChatProductPlaceholderTitle,
    pickMergedProductPrice,
} from "@/features/chat/model/ChatProductCard";
import { rememberChatPeerNickname } from "@/features/chat/api/FetchMemberNickname";
import {
    buildFallbackChatPeerName,
    enrichChatRoomPeerName,
    enrichChatRoomPeerNameAsync,
} from "@/features/chat/model/ChatPeerName";
import { isChatRoomUuid } from "@/features/chat/model/ChatRoomId";
import { fetchProductDetailBody } from "@/features/product/api/GetProductApi";
import { SALE_STATUS } from "@/features/product/model/Product";

const CHAT_API_TIMEOUT_MS = 60_000;
const CHAT_API_PATH = "/api/v1/chats";

export type ChatApiFailure =
    | { ok: false; message: string; status?: number; fallbackMock: boolean };

export type ListChatRoomsResult =
    | { ok: true; rooms: ChatRoom[]; memberId: string }
    | ChatApiFailure;

export type GetChatRoomResult =
    | { ok: true; room: ChatRoom; memberId: string }
    | ChatApiFailure;

export type CreateChatRoomResult =
    | { ok: true; room: ChatRoom; memberId: string }
    | ChatApiFailure;

export type LeaveChatRoomResult = { ok: true; chatRoomId: string } | ChatApiFailure;

export type MarkChatRoomReadResult =
    | { ok: true; chatRoomId: string; unreadCount: number }
    | ChatApiFailure;

export type ListChatMessagesResult =
    | { ok: true; messages: ChatMessage[]; memberId: string }
    | ChatApiFailure;

export type SendChatMessageResult =
    | { ok: true; message: ChatMessage; memberId: string }
    | ChatApiFailure;

export type TranslateChatMessageResult =
    | { ok: true; messageId: string; translatedContent: string }
    | ChatApiFailure;

function isChatApiConfigured(): boolean {
    return Boolean(process.env.CHAT_API_URL?.trim());
}

function readChatApiUrl(): string {
    const url = process.env.CHAT_API_URL?.trim().replace(/\/$/, "");

    if (!url) {
        throw new Error("CHAT_API_URL이 없습니다.");
    }

    return url;
}

// Gateway로 붙일 때는 Access Token을 넣고, 채팅 서비스 직접 호출 시 Internal Token을 쓴다.
// CHAT_API_VIA_GATEWAY가 true/false면 그 값을 쓰고, 비어 있을 때만 URL 포트로 추론한다.
function isChatApiViaGateway(): boolean {
    const flag = process.env.CHAT_API_VIA_GATEWAY?.trim().toLowerCase();

    if (flag === "true") {
        return true;
    }

    if (flag === "false") {
        return false;
    }

    const url = process.env.CHAT_API_URL?.trim() ?? "";

    return /:\/\/[^/]*:8000(?:\/|$)/.test(url) || /\/\/localhost:8000(?:\/|$)/.test(url);
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function readString(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function readNumber(value: unknown): number | undefined {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }

    if (typeof value === "string" && value.trim() !== "") {
        const parsed = Number(value);

        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }

    return undefined;
}

function readUuid(value: unknown): string | undefined {
    const text = readString(value);

    if (!text) {
        return undefined;
    }

    if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            text,
        )
    ) {
        return undefined;
    }

    return text;
}

function readDateTime(value: unknown): string | undefined {
    if (typeof value === "string" && value.trim() !== "") {
        return value.trim();
    }

    // Jackson이 배열로 직렬화하는 경우 [y,m,d,h,mi,s,nano]
    if (Array.isArray(value) && value.length >= 3) {
        const [year, month, day, hour = 0, minute = 0, second = 0] = value;

        if (
            typeof year !== "number" ||
            typeof month !== "number" ||
            typeof day !== "number"
        ) {
            return undefined;
        }

        const iso = new Date(
            Date.UTC(year, month - 1, day, Number(hour) || 0, Number(minute) || 0, Number(second) || 0),
        );

        return Number.isNaN(iso.getTime()) ? undefined : iso.toISOString();
    }

    return undefined;
}

function readErrorMessage(body: unknown, fallback: string): string {
    if (!isRecord(body)) {
        return fallback;
    }

    if (typeof body.message === "string" && body.message.trim() !== "") {
        return body.message.trim();
    }

    return fallback;
}

async function readAuthorizedChatMemberId(): Promise<
    { ok: true; memberId: string } | { ok: false; message: string; fallbackMock: boolean }
> {
    if (!isChatApiConfigured()) {
        return {
            ok: false,
            message: "CHAT_API_URL이 없어 목업을 사용합니다.",
            fallbackMock: true,
        };
    }

    const session = await readAuthMemberSession();

    if (session.ok) {
        return { ok: true, memberId: session.memberId };
    }

    if (session.reason === "expired") {
        await clearAuthSession();
        return { ok: false, message: AUTH_SESSION_EXPIRED_MESSAGE, fallbackMock: false };
    }

    // Gateway JWT가 없고 데모 세션만 있을 때: 직접 호출이면 Internal Token으로 목록을 연다.
    const authorizedMemberId = await readAuthorizedMemberId();

    if (authorizedMemberId && !isChatApiViaGateway()) {
        return { ok: true, memberId: authorizedMemberId };
    }

    if (authorizedMemberId && isChatApiViaGateway()) {
        // Gateway 채팅은 Access Token이 필요해서, 데모 세션만으로는 목업 목록으로 넘긴다.
        return {
            ok: false,
            message: "Gateway 채팅은 이메일 로그인이 필요해요. 목업 목록을 보여 줄게요.",
            fallbackMock: true,
        };
    }

    return {
        ok: false,
        message: "로그인한 회원으로만 채팅할 수 있어요.",
        fallbackMock: false,
    };
}

async function chatFetch(
    path: string,
    init: {
        method: "GET" | "POST";
        memberId: string;
        body?: unknown;
    },
): Promise<{ response: Response; body: unknown } | { error: string; fallbackMock: boolean }> {
    const headers: Record<string, string> = {
        Accept: "application/json",
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
    };

    if (isChatApiViaGateway()) {
        const authorization = await readAuthAccessToken();

        if (!authorization) {
            return {
                error: "로그인이 필요해요. Gateway 채팅 API는 Access Token이 필요합니다.",
                fallbackMock: false,
            };
        }

        headers.Authorization = authorization;
    } else {
        let internalToken: string;

        try {
            internalToken = await issueGatewayInternalToken(init.memberId);
        } catch (error) {
            return {
                error:
                    error instanceof Error && error.message.trim() !== ""
                        ? error.message.trim()
                        : "내부 인증 토큰을 만들지 못했어요.",
                fallbackMock: false,
            };
        }

        headers["X-Member-UUID"] = init.memberId;
        headers["X-Internal-Token"] = internalToken;
    }

    let response: Response;

    try {
        response = await fetch(`${readChatApiUrl()}${path}`, {
            method: init.method,
            headers,
            body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
            cache: "no-store",
            signal: AbortSignal.timeout(CHAT_API_TIMEOUT_MS),
        });
    } catch {
        return {
            error: "채팅 서비스에 연결하지 못했어요. CHAT_API_URL을 확인해 주세요.",
            fallbackMock: true,
        };
    }

    let body: unknown;

    try {
        body = await response.json();
    } catch {
        body = undefined;
    }

    return { response, body };
}

function mapSystemCode(value: unknown): ChatSystemCode | undefined {
    const text = readString(value);

    if (!text) {
        return undefined;
    }

    if ((Object.values(CHAT_SYSTEM_CODE) as string[]).includes(text)) {
        return text as ChatSystemCode;
    }

    return undefined;
}

// backend-chat productThumbnailKey(S3 object key) → 상품 카드와 동일한 공개 URL.
function resolveChatProductImageUrl(thumbnailKey: string): string {
    const value = thumbnailKey.trim();

    if (value === "") {
        return "";
    }

    if (value.startsWith("http://") || value.startsWith("https://")) {
        return value;
    }

    const base = process.env.PRODUCT_MEDIA_BASE_URL?.trim().replace(/\/$/, "");
    const path = value.startsWith("/") ? value : `/${value}`;

    if (base) {
        return `${base}${path}`;
    }

    const bucket = process.env.S3_BUCKET_NAME?.trim();
    const region = process.env.AWS_REGION?.trim() || "ap-northeast-2";

    if (!bucket) {
        return "";
    }

    return `https://${bucket}.s3.${region}.amazonaws.com${path}`;
}

function readProductSnapshot(raw: Record<string, unknown>): {
    productTitle?: string;
    productPrice?: number;
    productImageUrl?: string;
} {
    const productTitle = readString(raw.productTitle);
    // BigDecimal·별칭(productPriceAmount)도 허용한다.
    const productPrice =
        readNumber(raw.productPrice) ?? readNumber(raw.productPriceAmount);
    const thumbnailKey =
        readString(raw.productThumbnailKey) ??
        readString(raw.productThumbnailFileName) ??
        "";
    const productImageUrl = resolveChatProductImageUrl(thumbnailKey);

    return {
        productTitle,
        productPrice,
        productImageUrl: productImageUrl || undefined,
    };
}

// 요구사항: 채팅 상품 카드 = 썸네일·상품명·가격·판매 상태
// 목록 스냅샷에는 productStatus가 없어, 상태만으로 enrich 하면 방마다 N+1이 난다.
function needsChatProductCardEnrichment(
    room: ChatRoom,
    options?: { requireStatus?: boolean },
): boolean {
    if (!room.productId.trim()) {
        return false;
    }

    const missingCore =
        isChatProductPlaceholderTitle(room.productTitle) ||
        room.productImageUrl.trim() === "" ||
        room.productPrice <= 0;

    if (missingCore) {
        return true;
    }

    return Boolean(options?.requireStatus && room.productStatus.trim() === "");
}

function readProductStatusLabel(value: unknown): string {
    const text = readString(value)?.toUpperCase();

    if (text === "ON_SALE") {
        return SALE_STATUS.ON_SALE;
    }

    if (text === "RESERVED") {
        return SALE_STATUS.RESERVED;
    }

    if (text === "SOLD") {
        return SALE_STATUS.SOLD;
    }

    return "";
}

function readProductThumbnailFromDetail(raw: Record<string, unknown>): string {
    const medias = Array.isArray(raw.medias) ? raw.medias : [];
    let bestKey = "";
    let bestOrder = Number.POSITIVE_INFINITY;

    for (const item of medias) {
        if (!isRecord(item)) {
            continue;
        }

        const fileType = readString(item.fileType)?.toUpperCase();

        if (fileType === "VIDEO") {
            continue;
        }

        const mediaUrl = readString(item.mediaUrl);
        const fileName = readString(item.fileName);
        const key = mediaUrl || fileName || "";

        if (key === "") {
            continue;
        }

        const sortOrder = readNumber(item.sortOrder) ?? Number.MAX_SAFE_INTEGER;

        if (sortOrder < bestOrder) {
            bestOrder = sortOrder;
            bestKey = key;
        }
    }

    return resolveChatProductImageUrl(bestKey);
}

// 채팅 스냅샷이 비어 있으면(구 방·backfill 전) 상품 API로 카드 정보를 채운다.
async function enrichChatRoomProductCard(
    room: ChatRoom,
    options?: { requireStatus?: boolean },
): Promise<ChatRoom> {
    if (!needsChatProductCardEnrichment(room, options)) {
        return room;
    }

    try {
        const body = await fetchProductDetailBody(room.productId);

        if (!isRecord(body)) {
            return room;
        }

        const title = readString(body.title);
        const price = readNumber(body.price);
        const imageUrl = readProductThumbnailFromDetail(body);
        const statusLabel = readProductStatusLabel(body.status);

        if (!title && price === undefined && !imageUrl && !statusLabel) {
            return room;
        }

        return {
            ...room,
            productTitle: isChatProductPlaceholderTitle(room.productTitle)
                ? title || room.productTitle
                : room.productTitle,
            // 스냅샷 가격 0(무료)을 API 값으로 덮지 않는다. 미기재(플레이스홀더)일 때만 채운다.
            productPrice: pickMergedProductPrice(room.productPrice, price, room.productTitle),
            productImageUrl: room.productImageUrl.trim() || imageUrl,
            productStatus: room.productStatus.trim() || statusLabel,
        };
    } catch {
        return room;
    }
}

async function enrichChatRoomDisplay(
    room: ChatRoom,
    options?: { requireStatus?: boolean },
): Promise<ChatRoom> {
    const withProduct = await enrichChatRoomProductCard(room, options);

    // counterpartMemberId로 회원 nickname을 조회해 상품 카드 위 이름을 채운다.
    return enrichChatRoomPeerNameAsync(withProduct);
}

function mapSummaryRoom(raw: unknown, _memberId: string): ChatRoom | null {
    if (!isRecord(raw)) {
        return null;
    }

    const chatRoomId = readUuid(raw.chatRoomId);

    if (!chatRoomId) {
        return null;
    }

    const productId = readUuid(raw.productId) ?? "";
    const counterpartMemberId = readUuid(raw.counterpartMemberId) ?? "";
    const lastMessageAt = readDateTime(raw.lastMessageAt) ?? new Date().toISOString();
    const unreadCount = readNumber(raw.unreadCount) ?? 0;
    const snapshot = readProductSnapshot(raw);

    return {
        id: chatRoomId,
        productId,
        productTitle: snapshot.productTitle || "상품",
        productImageUrl: snapshot.productImageUrl || "",
        productPrice: snapshot.productPrice ?? 0,
        productStatus: "",
        sellerId: counterpartMemberId,
        peerName: buildFallbackChatPeerName(counterpartMemberId),
        peerHandle: counterpartMemberId,
        // 목록 응답만으로는 역할을 확정할 수 없어, 상세 조회 전 기본은 buyer로 둔다.
        myRole: CHAT_ROLE.BUYER,
        lastMessage: readString(raw.lastMessagePreview) ?? "",
        lastMessageAt,
        unreadCount,
    };
}

function mapCreateRoom(
    raw: unknown,
    memberId: string,
    productMeta?: {
        productTitle?: string;
        productImageUrl?: string;
        productPrice?: number;
        productStatus?: string;
        peerName?: string;
        peerHandle?: string;
    },
): ChatRoom | null {
    if (!isRecord(raw)) {
        return null;
    }

    const chatRoomId = readUuid(raw.chatRoomId);
    const productId = readUuid(raw.productId) ?? "";
    const sellerId = readUuid(raw.sellerId) ?? "";
    const buyerId = readUuid(raw.buyerId) ?? "";

    if (!chatRoomId) {
        return null;
    }

    const myRole: ChatRole =
        memberId === sellerId ? CHAT_ROLE.SELLER : CHAT_ROLE.BUYER;
    const peerId = myRole === CHAT_ROLE.BUYER ? sellerId : buyerId;
    const snapshot = readProductSnapshot(raw);

    return {
        id: chatRoomId,
        productId,
        // API 스냅샷을 우선하고, 없을 때만 생성 요청에 넘긴 상품 메타로 채운다.
        productTitle: snapshot.productTitle || productMeta?.productTitle?.trim() || "상품",
        productImageUrl:
            snapshot.productImageUrl || productMeta?.productImageUrl?.trim() || "",
        productPrice: snapshot.productPrice ?? productMeta?.productPrice ?? 0,
        productStatus: productMeta?.productStatus?.trim() || "",
        sellerId,
        peerName: productMeta?.peerName?.trim() || buildFallbackChatPeerName(peerId),
        peerHandle: productMeta?.peerHandle?.trim() || peerId,
        myRole,
        lastMessage: "",
        lastMessageAt: new Date().toISOString(),
        unreadCount: 0,
    };
}

function mapMessage(raw: unknown, memberId: string): ChatMessage | null {
    if (!isRecord(raw)) {
        return null;
    }

    const messageId = readUuid(raw.messageId);
    const chatRoomId = readUuid(raw.chatRoomId);

    if (!messageId || !chatRoomId) {
        return null;
    }

    const systemCode = mapSystemCode(raw.systemCode);
    const senderId = readUuid(raw.senderId);
    const mediaKeys = Array.isArray(raw.mediaKeys)
        ? raw.mediaKeys.filter((item): item is string => typeof item === "string")
        : [];

    let sender: ChatMessage["sender"] = "peer";

    if (systemCode) {
        sender = "system";
    } else if (senderId && senderId === memberId) {
        sender = "me";
    }

    return {
        id: messageId,
        roomId: chatRoomId,
        sender,
        content: readString(raw.content) ?? "",
        createdAt: readDateTime(raw.createdAt) ?? new Date().toISOString(),
        attachments: mediaKeys.map((key, index) => ({
            id: `${messageId}-media-${index}`,
            name: key.split("/").pop() || key,
            kind: /\.(mp4|mov)$/i.test(key) ? "video" : "image",
        })),
        systemCode,
        purchaseId: readUuid(raw.purchaseId),
        purchasePhase: undefined as ChatPurchasePhase | undefined,
    };
}

export async function listChatRooms(): Promise<ListChatRoomsResult> {
    const auth = await readAuthorizedChatMemberId();

    if (!auth.ok) {
        return auth;
    }

    const result = await chatFetch(CHAT_API_PATH, {
        method: "GET",
        memberId: auth.memberId,
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: readErrorMessage(
                result.body,
                `채팅방 목록을 불러오지 못했어요. (${result.response.status})`,
            ),
            fallbackMock: false,
        };
    }

    const list = Array.isArray(result.body) ? result.body : [];
    const mapped = list
        .map((item) => mapSummaryRoom(item, auth.memberId))
        .filter((item): item is ChatRoom => item !== null);
    const rooms = await Promise.all(mapped.map((room) => enrichChatRoomDisplay(room)));

    return { ok: true, rooms, memberId: auth.memberId };
}

export async function getChatRoom(chatRoomId: string): Promise<GetChatRoomResult> {
    const auth = await readAuthorizedChatMemberId();

    if (!auth.ok) {
        return auth;
    }

    const roomId = chatRoomId.trim();

    if (!isChatRoomUuid(roomId)) {
        return {
            ok: false,
            message: "채팅방 ID가 올바르지 않아요. 상품에서 채팅방을 다시 만들어 주세요.",
            fallbackMock: true,
        };
    }

    const result = await chatFetch(`${CHAT_API_PATH}/${roomId}`, {
        method: "GET",
        memberId: auth.memberId,
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: readErrorMessage(
                result.body,
                `채팅방을 불러오지 못했어요. (${result.response.status})`,
            ),
            fallbackMock: false,
        };
    }

    const mapped = mapCreateRoom(result.body, auth.memberId);

    if (!mapped) {
        return { ok: false, message: "채팅방 응답 형식이 올바르지 않아요.", fallbackMock: false };
    }

    // 단건은 상품 카드 배지용 상태가 필요해서, 스냅샷에 없을 때만 상세로 보강한다.
    const room = await enrichChatRoomDisplay(mapped, { requireStatus: true });

    return { ok: true, room, memberId: auth.memberId };
}

export async function findChatRoomByProductId(
    productId: string,
): Promise<GetChatRoomResult | { ok: false; message: string; fallbackMock: boolean; notFound: true }> {
    const trimmedProductId = productId.trim();
    const listed = await listChatRooms();

    if (!listed.ok) {
        return listed;
    }

    const matched = listed.rooms.find((room) => room.productId === trimmedProductId);

    if (!matched) {
        return {
            ok: false,
            message: "이 상품의 채팅방이 아직 없어요.",
            fallbackMock: false,
            notFound: true,
        };
    }

    const detail = await getChatRoom(matched.id);

    if (detail.ok) {
        return {
            ok: true,
            room: {
                ...detail.room,
                // 단건 조회가 backfill한 스냅샷을 우선하고, 비었을 때만 목록 값을 쓴다.
                productTitle:
                    detail.room.productTitle !== "상품"
                        ? detail.room.productTitle
                        : matched.productTitle || detail.room.productTitle,
                productImageUrl: detail.room.productImageUrl || matched.productImageUrl,
                productPrice: pickMergedProductPrice(
                    detail.room.productPrice,
                    matched.productPrice,
                    detail.room.productTitle,
                ),
                productStatus:
                    detail.room.productStatus.trim() || matched.productStatus.trim() || "",
                lastMessage: matched.lastMessage,
                lastMessageAt: matched.lastMessageAt,
                unreadCount: matched.unreadCount,
            },
            memberId: detail.memberId,
        };
    }

    if (!detail.fallbackMock) {
        return {
            ok: true,
            room: matched,
            memberId: listed.memberId,
        };
    }

    return detail;
}

export async function createChatRoom(input: {
    productId: string;
    sellerId: string;
    productTitle?: string;
    productImageUrl?: string;
    productPrice?: number;
    productStatus?: string;
    peerName?: string;
    peerHandle?: string;
}): Promise<CreateChatRoomResult> {
    const auth = await readAuthorizedChatMemberId();

    if (!auth.ok) {
        return auth;
    }

    const productId = input.productId.trim();
    const sellerId = input.sellerId.trim();

    if (productId.length !== 36 || sellerId.length !== 36) {
        return {
            ok: false,
            message: "상품·판매자 정보가 올바르지 않아요.",
            fallbackMock: false,
        };
    }

    // 이미 메시지가 있는 방이 목록에 있으면 생성 API(상품 조회)를 건너뛴다.
    const existing = await findChatRoomByProductId(productId);

    if (existing.ok) {
        const peerHandle = input.peerHandle?.trim() || existing.room.peerHandle;
        const peerName = input.peerName?.trim() || existing.room.peerName;

        if (peerHandle && peerName) {
            rememberChatPeerNickname(peerHandle, peerName);
        }

        return {
            ok: true,
            room: enrichChatRoomPeerName({
                ...existing.room,
                productTitle:
                    existing.room.productTitle !== "상품"
                        ? existing.room.productTitle
                        : input.productTitle?.trim() || existing.room.productTitle,
                productImageUrl:
                    existing.room.productImageUrl || input.productImageUrl?.trim() || "",
                productPrice: pickMergedProductPrice(
                    existing.room.productPrice,
                    input.productPrice,
                    existing.room.productTitle,
                ),
                productStatus: input.productStatus?.trim() || existing.room.productStatus,
                peerName,
                peerHandle,
            }),
            memberId: existing.memberId,
        };
    }

    const result = await chatFetch(CHAT_API_PATH, {
        method: "POST",
        memberId: auth.memberId,
        body: { productId, sellerId },
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        const message = readErrorMessage(
            result.body,
            `채팅방을 만들지 못했어요. (${result.response.status})`,
        );
        // 채팅 서버가 상품 서비스에 연결 못 하면 502. 목업 방으로 섞지 않는다.
        const productLookupFailed =
            result.response.status === 502 || message.includes("상품 정보를 확인하지 못했습니다");

        return {
            ok: false,
            status: result.response.status,
            message: productLookupFailed
                ? "채팅 서버가 상품 정보를 확인하지 못했어요. backend-chat을 SPRING_PROFILES_ACTIVE=local, PRODUCT_BASE_URL=http://localhost:8080 으로 다시 실행해 주세요."
                : message,
            fallbackMock: false,
        };
    }

    const mapped = mapCreateRoom(result.body, auth.memberId, input);

    if (!mapped) {
        return { ok: false, message: "채팅방 생성 응답 형식이 올바르지 않아요.", fallbackMock: false };
    }

    if (mapped.peerHandle && input.peerName?.trim()) {
        rememberChatPeerNickname(mapped.peerHandle, input.peerName);
    }

    const room = await enrichChatRoomDisplay(mapped, { requireStatus: true });

    return { ok: true, room, memberId: auth.memberId };
}

export async function leaveChatRoomApi(chatRoomId: string): Promise<LeaveChatRoomResult> {
    const auth = await readAuthorizedChatMemberId();

    if (!auth.ok) {
        return auth;
    }

    const roomId = chatRoomId.trim();

    if (!isChatRoomUuid(roomId)) {
        return {
            ok: false,
            message: "채팅방 ID가 올바르지 않아요.",
            fallbackMock: true,
        };
    }

    const result = await chatFetch(`${CHAT_API_PATH}/${roomId}/leave`, {
        method: "POST",
        memberId: auth.memberId,
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: readErrorMessage(
                result.body,
                `채팅방 나가기에 실패했어요. (${result.response.status})`,
            ),
            fallbackMock: false,
        };
    }

    return { ok: true, chatRoomId: roomId };
}

export async function markChatRoomReadApi(chatRoomId: string): Promise<MarkChatRoomReadResult> {
    const auth = await readAuthorizedChatMemberId();

    if (!auth.ok) {
        return auth;
    }

    const roomId = chatRoomId.trim();

    if (!isChatRoomUuid(roomId)) {
        return {
            ok: false,
            message: "채팅방 ID가 올바르지 않아요.",
            fallbackMock: true,
        };
    }

    const result = await chatFetch(`${CHAT_API_PATH}/${roomId}/read`, {
        method: "POST",
        memberId: auth.memberId,
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: readErrorMessage(
                result.body,
                `읽음 처리에 실패했어요. (${result.response.status})`,
            ),
            fallbackMock: false,
        };
    }

    const unreadCount =
        isRecord(result.body) && typeof result.body.unreadCount === "number"
            ? result.body.unreadCount
            : 0;

    return { ok: true, chatRoomId: roomId, unreadCount };
}

export async function listChatMessages(chatRoomId: string): Promise<ListChatMessagesResult> {
    const auth = await readAuthorizedChatMemberId();

    if (!auth.ok) {
        return auth;
    }

    const roomId = chatRoomId.trim();

    if (!isChatRoomUuid(roomId)) {
        return {
            ok: false,
            message: "채팅방 ID가 올바르지 않아요. 상품에서 채팅방을 다시 만들어 주세요.",
            fallbackMock: true,
        };
    }

    const result = await chatFetch(`${CHAT_API_PATH}/${roomId}/messages`, {
        method: "GET",
        memberId: auth.memberId,
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: readErrorMessage(
                result.body,
                `메시지를 불러오지 못했어요. (${result.response.status})`,
            ),
            fallbackMock: false,
        };
    }

    const list = Array.isArray(result.body) ? result.body : [];
    const messages = list
        .map((item) => mapMessage(item, auth.memberId))
        .filter((item): item is ChatMessage => item !== null);

    return { ok: true, messages, memberId: auth.memberId };
}

export async function sendChatMessageApi(input: {
    chatRoomId: string;
    content: string;
    mediaKeys?: string[];
}): Promise<SendChatMessageResult> {
    const auth = await readAuthorizedChatMemberId();

    if (!auth.ok) {
        return auth;
    }

    const roomId = input.chatRoomId.trim();
    const content = input.content.trim();
    const mediaKeys = (input.mediaKeys ?? []).map((item) => item.trim()).filter(Boolean);

    if (!isChatRoomUuid(roomId)) {
        return {
            ok: false,
            message: "채팅방 ID가 올바르지 않아요. 상품에서 채팅방을 다시 만들어 주세요.",
            fallbackMock: true,
        };
    }

    if (content === "" && mediaKeys.length === 0) {
        return { ok: false, message: "메시지 내용을 입력해 주세요.", fallbackMock: false };
    }

    const result = await chatFetch(`${CHAT_API_PATH}/${roomId}/messages`, {
        method: "POST",
        memberId: auth.memberId,
        body: {
            content: content === "" ? null : content,
            mediaKeys,
        },
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: readErrorMessage(
                result.body,
                `메시지 전송에 실패했어요. (${result.response.status})`,
            ),
            fallbackMock: false,
        };
    }

    const message = mapMessage(result.body, auth.memberId);

    if (!message) {
        return { ok: false, message: "메시지 응답 형식이 올바르지 않아요.", fallbackMock: false };
    }

    return { ok: true, message, memberId: auth.memberId };
}

export async function translateChatMessageApi(input: {
    messageId: string;
    targetLanguage: string;
}): Promise<TranslateChatMessageResult> {
    const auth = await readAuthorizedChatMemberId();

    if (!auth.ok) {
        return auth;
    }

    const messageId = input.messageId.trim();
    const targetLanguage = input.targetLanguage.trim() || "ko";

    const result = await chatFetch(`${CHAT_API_PATH}/messages/${messageId}/translate`, {
        method: "POST",
        memberId: auth.memberId,
        body: { targetLanguage },
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: readErrorMessage(
                result.body,
                `번역에 실패했어요. (${result.response.status})`,
            ),
            fallbackMock: false,
        };
    }

    if (!isRecord(result.body)) {
        return { ok: false, message: "번역 응답 형식이 올바르지 않아요.", fallbackMock: false };
    }

    const translatedContent = readString(result.body.translatedContent);

    if (!translatedContent) {
        return { ok: false, message: "번역 결과가 비어 있어요.", fallbackMock: false };
    }

    return {
        ok: true,
        messageId: readUuid(result.body.messageId) ?? messageId,
        translatedContent,
    };
}
