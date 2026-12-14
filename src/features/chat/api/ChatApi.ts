"use server";

import {
    clearAuthSession,
    readAuthAccessToken,
    readAuthMemberSession,
    readAuthorizedMemberId,
} from "@/features/auth/api/AuthSessionCookie";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import {
    CHAT_MESSAGE_MAX_LENGTH,
    CHAT_ROLE,
    CHAT_SYSTEM_CODE,
    CHAT_WARNING_CODE,
    isChatPurchaseSystemCode,
    isChatTradeSystemCode,
    isChatWarningSystemCode,
    toChatPurchasePhaseFromTradePhase,
    type ChatMessage,
    type ChatPurchasePhase,
    type ChatPurchaseSystemCode,
    type ChatRole,
    type ChatRoom,
    type ChatSystemCode,
    type ChatWarningCode,
} from "@/features/chat/model/Chat";
import { fetchTradeDetail } from "@/features/order/api/TradeApi";
import { ORDER_TAB } from "@/features/order/model/Order";
import {
    fillChatRoomProductCard,
    fillChatRoomsProductCards,
} from "@/features/chat/api/FillChatProductCard";
import { pickMergedProductPrice } from "@/features/chat/model/ChatProductCard";
import {
    buildFallbackChatPeerName,
    enrichChatRoomPeerName,
    enrichChatRoomPeerNameAsync,
    enrichChatRoomsPeerNameAsync,
    isPlaceholderChatPeerName,
} from "@/features/chat/model/ChatPeerName";
import { isChatRoomUuid } from "@/features/chat/model/ChatRoomId";
import { resolveChatMediaUrl } from "@/features/chat/api/ResolveChatMediaUrl";

const CHAT_API_TIMEOUT_MS = 60_000;
const CHAT_API_PATH = "/api/v1/chats";

export type ChatApiFailure = { ok: false; message: string; status?: number; fallbackMock: boolean };

export type ListChatRoomsResult =
    { ok: true; rooms: ChatRoom[]; memberId: string } | ChatApiFailure;

export type GetChatRoomResult = { ok: true; room: ChatRoom; memberId: string } | ChatApiFailure;

export type CreateChatRoomResult = { ok: true; room: ChatRoom; memberId: string } | ChatApiFailure;

export type LeaveChatRoomResult = { ok: true; chatRoomId: string } | ChatApiFailure;

export type MarkChatRoomReadResult =
    { ok: true; chatRoomId: string; unreadCount: number } | ChatApiFailure;

export type ListChatMessagesResult =
    { ok: true; messages: ChatMessage[]; memberId: string } | ChatApiFailure;

export type SendChatMessageResult =
    { ok: true; message: ChatMessage; memberId: string } | ChatApiFailure;

export type TranslateChatMessageResult =
    | {
          ok: true;
          messageId: string;
          targetLanguage: string;
          translatedContent: string;
      }
    | ChatApiFailure;

export type CreateChatSystemMessageResult =
    { ok: true; message: ChatMessage; memberId: string } | ChatApiFailure;

// backend-chat ErrorCode — Google Translation 호출 결과
const TRANSLATION_LOCKED_CODE = 9001;
const TRANSLATION_FAILED_CODE = 5021;
const INVALID_REQUEST_CODE = 4002;
const MESSAGE_SEND_LOCKED_CODE = 9000;
const CHAT_ROOM_ALREADY_LEFT_CODE = 4090;

function readErrorCode(body: unknown): number | undefined {
    if (!isRecord(body) || typeof body.code !== "number" || !Number.isFinite(body.code)) {
        return undefined;
    }

    return body.code;
}

function normalizeTargetLanguage(value: string): string | undefined {
    const language = value.trim().toLowerCase();

    // backend-chat: en, ceb, en-US처럼 2~3글자(+옵션 지역)만 허용
    if (!/^[a-z]{2,3}(?:-[a-z]{2})?$/i.test(language)) {
        return undefined;
    }

    return language;
}

function readTranslateErrorMessage(body: unknown, status: number): string {
    const code = readErrorCode(body);
    const detail = readErrorMessage(body, "");

    if (code === TRANSLATION_LOCKED_CODE || status === 429) {
        return detail || "번역 요청이 잠시 제한됐어요. 10초 뒤 다시 시도해 주세요.";
    }

    if (code === TRANSLATION_FAILED_CODE || status === 502) {
        return detail || "번역 서비스에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.";
    }

    if (code === INVALID_REQUEST_CODE || status === 400) {
        return detail || "번역할 본문이 없거나 요청이 올바르지 않아요.";
    }

    if (status === 404) {
        return detail || "메시지를 찾을 수 없어요.";
    }

    if (status === 403) {
        return detail || "이 채팅방 참여자만 번역할 수 있어요.";
    }

    return detail || `번역에 실패했어요. (${status})`;
}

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

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function readChatMediaStringList(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean);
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

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text)) {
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

        if (typeof year !== "number" || typeof month !== "number" || typeof day !== "number") {
            return undefined;
        }

        const iso = new Date(
            Date.UTC(
                year,
                month - 1,
                day,
                Number(hour) || 0,
                Number(minute) || 0,
                Number(second) || 0,
            ),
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
            message: "채팅 목록을 불러오지 못했어요.",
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

    // #146 이후 채팅은 Gateway Access Token만 쓴다. 데모 세션만 있으면 목업으로 넘긴다.
    const authorizedMemberId = await readAuthorizedMemberId();

    if (authorizedMemberId) {
        return {
            ok: false,
            message: "이메일로 로그인하면 채팅을 이용할 수 있어요.",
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
        body?: unknown;
    },
): Promise<{ response: Response; body: unknown } | { error: string; fallbackMock: boolean }> {
    const headers: Record<string, string> = {
        Accept: "application/json",
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
    };

    // Gateway가 Access Token을 검증한 뒤 X-Member-UUID·X-Internal-Token을 붙인다.
    const authorization = await readAuthAccessToken();

    if (!authorization) {
        return {
            error: "로그인이 필요해요.",
            fallbackMock: false,
        };
    }

    headers.Authorization = authorization;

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
            error: "채팅 서비스에 연결하지 못했어요.",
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

function mapWarningCode(value: unknown): ChatWarningCode | undefined {
    const text = readString(value);

    if (!text) {
        return undefined;
    }

    if ((Object.values(CHAT_WARNING_CODE) as string[]).includes(text)) {
        return text as ChatWarningCode;
    }

    return undefined;
}

function warningSystemCodeFromWarning(warningCode: ChatWarningCode): ChatSystemCode {
    if (warningCode === CHAT_WARNING_CODE.PERSONAL_INFO) {
        return CHAT_SYSTEM_CODE.PERSONAL_INFO_WARNING;
    }

    return CHAT_SYSTEM_CODE.EXTERNAL_PAYMENT_WARNING;
}

async function fillChatPurchasePhases(messages: ChatMessage[]): Promise<ChatMessage[]> {
    const purchaseIds = [
        ...new Set(
            messages
                .filter(
                    (message) =>
                        isChatTradeSystemCode(message.systemCode) &&
                        Boolean(message.purchaseId?.trim()),
                )
                .map((message) => message.purchaseId!.trim()),
        ),
    ];

    if (purchaseIds.length === 0) {
        return messages;
    }

    const phaseByPurchaseId = new Map<string, ChatPurchasePhase>();

    await Promise.all(
        purchaseIds.map(async (purchaseId) => {
            try {
                const order = await fetchTradeDetail(purchaseId, ORDER_TAB.BUY);
                const purchasePhase = toChatPurchasePhaseFromTradePhase(order.phase);

                if (purchasePhase) {
                    phaseByPurchaseId.set(purchaseId, purchasePhase);
                }
            } catch {
                // 거래 상태를 못 읽으면 버튼을 숨긴 채 카드만 보여 준다.
            }
        }),
    );

    return messages.map((message) => {
        const purchaseId = message.purchaseId?.trim();

        if (!purchaseId || !isChatTradeSystemCode(message.systemCode)) {
            return message;
        }

        const purchasePhase = phaseByPurchaseId.get(purchaseId);

        if (!purchasePhase) {
            return message;
        }

        return { ...message, purchasePhase };
    });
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
    const productPrice = readNumber(raw.productPrice) ?? readNumber(raw.productPriceAmount);
    const thumbnailKey =
        readString(raw.productThumbnailKey) ?? readString(raw.productThumbnailFileName) ?? "";
    const productImageUrl = resolveChatProductImageUrl(thumbnailKey);

    return {
        productTitle,
        productPrice,
        productImageUrl: productImageUrl || undefined,
    };
}

export type ChatRoomEnrichOptions = {
    // 메시지 수신 갱신은 상품 목록을 다시 훑지 않는다.
    enrichProducts?: boolean;
};

async function enrichChatRoomDisplay(
    room: ChatRoom,
    options?: ChatRoomEnrichOptions,
): Promise<ChatRoom> {
    // 채팅 방 스냅샷은 생성 시점 값이라, 표시 카드는 현재 상품 목록으로 덮는다.
    const filled = options?.enrichProducts === false ? room : await fillChatRoomProductCard(room);

    try {
        return await enrichChatRoomPeerNameAsync(filled);
    } catch {
        return enrichChatRoomPeerName(filled);
    }
}

async function enrichChatRoomsDisplay(
    rooms: ChatRoom[],
    options?: ChatRoomEnrichOptions,
): Promise<ChatRoom[]> {
    const filled =
        options?.enrichProducts === false ? rooms : await fillChatRoomsProductCards(rooms);

    try {
        return await enrichChatRoomsPeerNameAsync(filled);
    } catch {
        return filled.map((room) => enrichChatRoomPeerName(room));
    }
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
        productPrice: snapshot.productPrice,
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

    const myRole: ChatRole = memberId === sellerId ? CHAT_ROLE.SELLER : CHAT_ROLE.BUYER;
    const peerId = myRole === CHAT_ROLE.BUYER ? sellerId : buyerId;
    const snapshot = readProductSnapshot(raw);

    return {
        id: chatRoomId,
        productId,
        // API 스냅샷을 우선하고, 없을 때만 생성 요청에 넘긴 상품 메타로 채운다.
        productTitle: snapshot.productTitle || productMeta?.productTitle?.trim() || "상품",
        productImageUrl: snapshot.productImageUrl || productMeta?.productImageUrl?.trim() || "",
        productPrice: snapshot.productPrice ?? productMeta?.productPrice,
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

    const warningCode = mapWarningCode(raw.warningCode);
    const systemCode =
        mapSystemCode(raw.systemCode) ??
        (warningCode ? warningSystemCodeFromWarning(warningCode) : undefined);
    const senderId = readUuid(raw.senderId);
    const mediaKeys = readChatMediaStringList(raw.mediaKeys);
    const mediaUrls = readChatMediaStringList(raw.mediaUrls);
    const mediaCount = Math.max(mediaKeys.length, mediaUrls.length);

    let sender: ChatMessage["sender"] = "peer";

    if (systemCode || warningCode || isChatWarningSystemCode(systemCode)) {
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
        attachments: Array.from({ length: mediaCount }, (_, index) => {
            const key = mediaKeys[index] ?? "";
            const remoteUrl = mediaUrls[index] ?? "";
            const source = remoteUrl !== "" ? remoteUrl : key;
            const kindSource = key !== "" ? key : remoteUrl;
            const kind = /\.(mp4|mov)(?:\?|$)/i.test(kindSource)
                ? ("video" as const)
                : ("image" as const);

            return {
                id: `${messageId}-media-${index}`,
                name: (key || remoteUrl).split("/").pop() || key || remoteUrl,
                kind,
                // mediaUrls가 있으면 BE 공개 URL을 쓰고, 없으면 object key로 표시 URL을 만든다.
                url: source !== "" ? resolveChatMediaUrl(source) : undefined,
            };
        }),
        systemCode,
        warningCode,
        purchaseId: readUuid(raw.purchaseId),
        purchasePhase: undefined as ChatPurchasePhase | undefined,
    };
}

export async function listChatRooms(options?: ChatRoomEnrichOptions): Promise<ListChatRoomsResult> {
    const auth = await readAuthorizedChatMemberId();

    if (!auth.ok) {
        return auth;
    }

    const result = await chatFetch(CHAT_API_PATH, {
        method: "GET",
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        // Gateway JWT 불일치·만료면 목업으로 바꾸지 않고 재로그인을 안내한다.
        if (result.response.status === 401) {
            return {
                ok: false,
                status: 401,
                message:
                    readErrorMessage(result.body, "") ||
                    "채팅 인증에 실패했어요. 다시 로그인한 뒤 목록을 확인해 주세요.",
                fallbackMock: false,
            };
        }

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
    const rooms = await enrichChatRoomsDisplay(mapped, options);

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

    const room = await enrichChatRoomDisplay(mapped);

    return { ok: true, room, memberId: auth.memberId };
}

export async function findChatRoomByProductId(
    productId: string,
): Promise<
    GetChatRoomResult | { ok: false; message: string; fallbackMock: boolean; notFound: true }
> {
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
        // 클라이언트 닉네임은 초기 화면 표시에만 쓰고, 서버 공용 캐시에는 넣지 않는다.
        const peerHandle = existing.room.peerHandle;
        const peerId = existing.room.peerHandle.trim();
        const peerName = !isPlaceholderChatPeerName(existing.room.peerName, peerId)
            ? existing.room.peerName
            : input.peerName?.trim() || existing.room.peerName;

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
        body: { productId, sellerId },
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        const code = readErrorCode(result.body);
        const alreadyLeft = result.response.status === 409 || code === CHAT_ROOM_ALREADY_LEFT_CODE;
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
            message: alreadyLeft
                ? "이미 나간 채팅방이에요. 같은 상품으로는 다시 만들 수 없어요."
                : productLookupFailed
                  ? "채팅 서버가 상품 정보를 확인하지 못했어요. backend-chat을 SPRING_PROFILES_ACTIVE=local, PRODUCT_BASE_URL=http://localhost:8080 으로 다시 실행해 주세요."
                  : message,
            fallbackMock: false,
        };
    }

    const mapped = mapCreateRoom(result.body, auth.memberId, input);

    if (!mapped) {
        return {
            ok: false,
            message: "채팅방 생성 응답 형식이 올바르지 않아요.",
            fallbackMock: false,
        };
    }

    const room = await enrichChatRoomDisplay(mapped);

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
    const messages = await fillChatPurchasePhases(
        list
            .map((item) => mapMessage(item, auth.memberId))
            .filter((item): item is ChatMessage => item !== null),
    );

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

    if (content.length > CHAT_MESSAGE_MAX_LENGTH) {
        return {
            ok: false,
            message: `메시지는 최대 ${CHAT_MESSAGE_MAX_LENGTH}자까지 보낼 수 있어요.`,
            fallbackMock: false,
        };
    }

    const result = await chatFetch(`${CHAT_API_PATH}/${roomId}/messages`, {
        method: "POST",
        body: {
            content: content === "" ? null : content,
            mediaKeys,
        },
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        const code = readErrorCode(result.body);
        const sendLocked = result.response.status === 429 || code === MESSAGE_SEND_LOCKED_CODE;

        return {
            ok: false,
            status: result.response.status,
            message: sendLocked
                ? "메시지 전송이 잠시 제한됐어요. 10초 뒤 다시 시도해 주세요."
                : readErrorMessage(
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

// POST /api/v1/chats/{chatRoomId}/system-messages. 같은 방·purchaseId·코드면 기존 메시지를 반환한다.
export async function createChatSystemMessageApi(input: {
    chatRoomId: string;
    systemCode: ChatPurchaseSystemCode;
    purchaseId: string;
    content?: string;
}): Promise<CreateChatSystemMessageResult> {
    const auth = await readAuthorizedChatMemberId();

    if (!auth.ok) {
        return auth;
    }

    const roomId = input.chatRoomId.trim();
    const purchaseId = input.purchaseId.trim();
    const systemCode = input.systemCode;
    const content = input.content?.trim() ?? "";

    if (!isChatRoomUuid(roomId)) {
        return {
            ok: false,
            message: "채팅방 ID가 올바르지 않아요. 상품에서 채팅방을 다시 만들어 주세요.",
            fallbackMock: true,
        };
    }

    if (!readUuid(purchaseId)) {
        return { ok: false, message: "구매 거래 ID가 올바르지 않아요.", fallbackMock: false };
    }

    if (!isChatPurchaseSystemCode(systemCode)) {
        return {
            ok: false,
            message: "채팅 시스템 메시지 코드가 올바르지 않아요.",
            fallbackMock: false,
        };
    }

    if (content.length > 2000) {
        return {
            ok: false,
            message: "시스템 메시지 내용은 2000자까지 입력할 수 있어요.",
            fallbackMock: false,
        };
    }

    const result = await chatFetch(`${CHAT_API_PATH}/${roomId}/system-messages`, {
        method: "POST",
        body: {
            systemCode,
            purchaseId,
            ...(content === "" ? {} : { content }),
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
                `채팅 시스템 메시지를 남기지 못했어요. (${result.response.status})`,
            ),
            fallbackMock: false,
        };
    }

    const message = mapMessage(result.body, auth.memberId);

    if (!message) {
        return {
            ok: false,
            message: "시스템 메시지 응답 형식이 올바르지 않아요.",
            fallbackMock: false,
        };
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
    const targetLanguage = normalizeTargetLanguage(input.targetLanguage) ?? "ko";

    if (messageId === "") {
        return { ok: false, message: "번역할 메시지가 없어요.", fallbackMock: false };
    }

    // backend-chat Google Cloud Translation Basic(v2). 같은 언어는 서버 캐시를 반환한다.
    const result = await chatFetch(`${CHAT_API_PATH}/messages/${messageId}/translate`, {
        method: "POST",
        body: { targetLanguage },
    });

    if ("error" in result) {
        return { ok: false, message: result.error, fallbackMock: result.fallbackMock };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: readTranslateErrorMessage(result.body, result.response.status),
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
        targetLanguage: readString(result.body.targetLanguage) ?? targetLanguage,
        translatedContent,
    };
}
