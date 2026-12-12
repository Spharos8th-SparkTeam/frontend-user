"use server";

// 구매/배송 API는 Gateway로만 호출한다. Access Token은 Authorization에 두고,
// X-Member-UUID·X-Internal-Token은 Gateway가 붙인다. 조회 주체 UUID는 매핑에만 쓴다.
import {
    clearAuthSession,
    readAuthAccessToken,
    readAuthMemberSession,
} from "@/features/auth/api/AuthSessionCookie";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import {
    ORDER_TAB,
    TRADE_STATUS,
    type Order,
    type OrderParty,
    type OrderTab,
    type TradeStatus,
} from "@/features/order/model/Order";

const TRADE_API_TIMEOUT_MS = 60_000;

export type TradePhase =
    | "REQUESTED"
    | "AWAITING_PAYMENT"
    | "PAID"
    | "SHIPPING"
    | "DELIVERED"
    | "CONFIRMED"
    | "CANCEL_REQUESTED"
    | "CANCELED";

const PAYMENT_STATUS_LABEL: Record<string, string> = {
    PAID: "결제 완료",
    PENDING: "결제 대기",
    AWAITING: "결제 대기",
    AWAITING_PAYMENT: "결제 대기",
    FAILED: "결제 실패",
    CANCELED: "결제 취소",
    CANCELLED: "결제 취소",
    REFUNDED: "환불 완료",
};

function readTradeApiUrl(): string {
    const url = process.env.TRADE_API_URL?.trim().replace(/\/$/, "");

    if (!url) {
        throw new Error("TRADE_API_URL이 없습니다.");
    }

    return url;
}

// 로그인 쿠키의 회원 UUID를 조회 주체로 쓴다. 만료는 일반 미로그인과 구분한다.
async function readTradeMemberUuid(): Promise<string> {
    const session = await readAuthMemberSession();

    if (session.ok) {
        return session.memberId;
    }

    if (session.reason === "expired") {
        await clearAuthSession();
        throw new Error(AUTH_SESSION_EXPIRED_MESSAGE);
    }

    throw new Error("로그인한 회원으로만 주문을 조회할 수 있습니다.");
}

const TRADE_UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readTradeUuid(value: unknown): string | undefined {
    const text = readString(value)?.trim();

    if (!text || !TRADE_UUID_PATTERN.test(text)) {
        return undefined;
    }

    return text;
}

function requireTradeUuid(value: string, label: string): string {
    const trimmed = value.trim();

    if (!TRADE_UUID_PATTERN.test(trimmed)) {
        throw new Error(`${label}가 올바르지 않습니다.`);
    }

    return trimmed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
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

function readString(value: unknown): string | undefined {
    return typeof value === "string" ? value : undefined;
}

function toPaymentStatusLabel(value: string | undefined): string | undefined {
    if (!value) {
        return undefined;
    }

    return PAYMENT_STATUS_LABEL[value] ?? value;
}

async function readErrorMessage(response: Response): Promise<string | undefined> {
    try {
        const body: unknown = await response.json();

        if (isRecord(body) && typeof body.message === "string" && body.message.trim() !== "") {
            return body.message;
        }
    } catch {
        return undefined;
    }

    return undefined;
}

async function requestTradeApi(
    path: string,
    init?: {
        method?: "GET" | "POST";
        body?: unknown;
    },
): Promise<unknown> {
    await readTradeMemberUuid();
    const authorization = await readAuthAccessToken();

    if (!authorization) {
        throw new Error("로그인이 필요합니다.");
    }

    const method = init?.method ?? "GET";
    let response: Response;

    try {
        response = await fetch(`${readTradeApiUrl()}${path}`, {
            method,
            headers: {
                Accept: "application/json",
                Authorization: authorization,
                ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
            },
            body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
            signal: AbortSignal.timeout(TRADE_API_TIMEOUT_MS),
            cache: "no-store",
        });
    } catch {
        throw new Error(`구매/배송 서비스에 연결하지 못했습니다. ${path}`);
    }

    if (!response.ok) {
        const detail = await readErrorMessage(response);

        throw new Error(detail ?? `구매/배송 서비스 응답 ${response.status}. ${path}`);
    }

    return response.json() as Promise<unknown>;
}

function mapTradePhaseToStatus(phase: TradePhase): TradeStatus {
    if (phase === "CANCELED") {
        return TRADE_STATUS.CANCELLED;
    }

    if (phase === "CANCEL_REQUESTED") {
        return TRADE_STATUS.CANCEL_REQUESTED;
    }

    if (phase === "CONFIRMED") {
        // 정산 API 연동 전에는 구매 확정까지만 표시한다. SETTLED는 정산 데이터가 있을 때 쓴다.
        return TRADE_STATUS.CONFIRMED;
    }

    if (phase === "DELIVERED") {
        return TRADE_STATUS.DELIVERED;
    }

    if (phase === "SHIPPING") {
        return TRADE_STATUS.SHIPPING;
    }

    // REQUESTED, AWAITING_PAYMENT, PAID 등
    return TRADE_STATUS.IN_PROGRESS;
}

function resolveProductImageUrl(thumbnailKey: string): string {
    const key = thumbnailKey.trim();

    if (key.startsWith("http://") || key.startsWith("https://")) {
        return key;
    }

    return "";
}

function formatDateTime(value: string | null | undefined): string | undefined {
    if (!value) {
        return undefined;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const hh = String(date.getHours()).padStart(2, "0");
    const mi = String(date.getMinutes()).padStart(2, "0");

    return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;
}

function formatDate(value: string | null | undefined): string {
    if (!value) {
        return "-";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");

    return `${yyyy}.${mm}.${dd}`;
}

function buildAddress(
    line: string | null | undefined,
    detail: string | null | undefined,
    postcode: string | null | undefined,
): string {
    const parts = [line, detail, postcode ? `(${postcode})` : ""].filter(
        (part) => typeof part === "string" && part.trim() !== "",
    );

    return parts.length > 0 ? parts.join(" ") : "-";
}

function toParty(id: string, name: string): OrderParty {
    return {
        id,
        name: name.trim() || "회원",
        handle: "",
        city: "",
    };
}

function parseSummary(value: unknown, tab: OrderTab): Order {
    if (!isRecord(value)) {
        throw new Error("거래 목록 응답 형식이 다릅니다.");
    }

    const tradeId = readString(value.tradeId);
    const productId = readString(value.productId);
    const productTitle = readString(value.productTitle);
    const thumbnailKey = readString(value.productThumbnailKey) ?? "";
    const price = readNumber(value.productPriceAmount);
    const phase = readString(value.phase) as TradePhase | undefined;
    // 백엔드 스냅샷에 createdAt이 null인 시드 데이터가 있어 날짜는 선택 값으로 둔다.
    const createdAt = readString(value.createdAt);

    if (!tradeId || !productId || !productTitle || price === undefined || !phase) {
        throw new Error("거래 목록 응답에 필수 값이 없습니다.");
    }

    return {
        id: tradeId,
        tab,
        status: mapTradePhaseToStatus(phase),
        phase,
        orderedAt: formatDate(createdAt),
        productId,
        productTitle,
        productImageUrl: resolveProductImageUrl(thumbnailKey),
        productDescription: "",
        quantity: 1,
        price,
        shippingAddress: "-",
        customsCode: "-",
        shippingFee: 0,
        counterparty: toParty("", tab === ORDER_TAB.BUY ? "판매자" : "구매자"),
    };
}

function resolveDetailTab(
    preferredTab: OrderTab,
    memberId: string,
    buyerId: string,
    sellerId: string,
): OrderTab {
    if (memberId && sellerId && memberId === sellerId && memberId !== buyerId) {
        return ORDER_TAB.SALE;
    }

    if (memberId && buyerId && memberId === buyerId) {
        return ORDER_TAB.BUY;
    }

    return preferredTab;
}

function parseDetail(value: unknown, preferredTab: OrderTab, memberId: string): Order {
    if (!isRecord(value)) {
        throw new Error("거래 상세 응답 형식이 다릅니다.");
    }

    const tradeId = readString(value.tradeId);
    const productId = readString(value.productId);
    const sellerId = readString(value.sellerId) ?? "";
    const buyerId = readString(value.buyerId) ?? "";
    const productTitle = readString(value.productTitle);
    const thumbnailKey = readString(value.productThumbnailKey) ?? "";
    const price = readNumber(value.productPriceAmount);
    const deliveryFee = readNumber(value.deliveryFeeAmount) ?? 0;
    const phase = readString(value.phase) as TradePhase | undefined;
    const createdAt = readString(value.createdAt);
    const sellerNickname = readString(value.sellerNickname) ?? "판매자";
    const buyerNickname = readString(value.buyerNickname) ?? "구매자";
    const paidAtRaw = readString(value.paidAt);
    const paidAt = formatDateTime(paidAtRaw ?? null);
    // 계약: 거래 상세는 해당 주문의 결제 UUID를 paymentUuid(또는 paymentId)로 내려준다.
    // 선행 backend-purchase-delivery#34. develop에 없으면 결제 상세 보강이 건너뛰어질 수 있다.
    const paymentUuid =
        readString(value.paymentUuid)?.trim() || readString(value.paymentId)?.trim() || undefined;
    const paymentMethod = readString(value.paymentMethod);
    const paymentStatus = toPaymentStatusLabel(readString(value.paymentStatus));
    const settlementAmount = readNumber(value.settlementAmount);
    const settlementStatus = readString(value.settlementStatus);
    const settlementCompletedAt = formatDateTime(readString(value.settlementCompletedAt) ?? null);

    if (!tradeId || !productId || !productTitle || price === undefined || !phase) {
        throw new Error("거래 상세 응답에 필수 값이 없습니다.");
    }

    const tab = resolveDetailTab(preferredTab, memberId, buyerId, sellerId);
    let status = mapTradePhaseToStatus(phase);

    // 정산 결과가 응답에 있을 때만 정산 완료로 올린다.
    if (
        tab === ORDER_TAB.SALE &&
        phase === "CONFIRMED" &&
        (settlementAmount !== undefined ||
            Boolean(settlementStatus) ||
            Boolean(settlementCompletedAt))
    ) {
        status = TRADE_STATUS.SETTLED;
    }

    const shippingAddress = buildAddress(
        readString(value.buyerAddressLine) ?? null,
        readString(value.buyerAddressDetail) ?? null,
        readString(value.buyerPostcode) ?? null,
    );

    return {
        id: tradeId,
        tab,
        status,
        phase,
        orderedAt: formatDate(createdAt ?? paidAtRaw),
        productId,
        productTitle,
        productImageUrl: resolveProductImageUrl(thumbnailKey),
        productDescription: "",
        quantity: 1,
        price,
        paymentUuid:
            paymentUuid &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
                paymentUuid,
            )
                ? paymentUuid
                : undefined,
        paymentMethod,
        paymentStatus,
        paidAt,
        shippingAddress,
        customsCode: "-",
        shippingFee: deliveryFee,
        settlementAmount,
        settlementStatus,
        settlementCompletedAt,
        counterparty:
            tab === ORDER_TAB.BUY
                ? toParty(sellerId, sellerNickname)
                : toParty(buyerId, buyerNickname),
    };
}

function parseSummaryList(body: unknown[], tab: OrderTab): Order[] {
    const orders: Order[] = [];

    for (const item of body) {
        try {
            orders.push(parseSummary(item, tab));
        } catch {
            // 시드/스냅샷 한 건이 깨져도 목록 전체가 실패하지 않게 건너뛴다.
        }
    }

    return orders;
}

export async function fetchPurchaseTradeList(): Promise<Order[]> {
    const body = await requestTradeApi("/api/v1/orders");

    if (!Array.isArray(body)) {
        throw new Error("구매 내역 응답 형식이 다릅니다.");
    }

    return parseSummaryList(body, ORDER_TAB.BUY);
}

export async function fetchSellTradeList(): Promise<Order[]> {
    const body = await requestTradeApi("/api/v1/orders/sell");

    if (!Array.isArray(body)) {
        throw new Error("판매 내역 응답 형식이 다릅니다.");
    }

    return parseSummaryList(body, ORDER_TAB.SALE);
}

export async function fetchTradeDetail(tradeId: string, tab: OrderTab): Promise<Order> {
    const memberId = await readTradeMemberUuid();
    const body = await requestTradeApi(`/api/v1/orders/${tradeId}`);

    return parseDetail(body, tab, memberId);
}

export type TradeChatSnapshot = {
    tradeId: string;
    phase: TradePhase;
    productId: string;
    productTitle: string;
    productPrice: number;
};

export type TradeActionResult = {
    tradeId: string;
    phase: TradePhase;
    message: string;
    productPriceAmount?: number;
    feeRatePercent?: number;
    feeAmount?: number;
    netAmount?: number;
};

const TRADE_PHASE_SET = new Set<string>([
    "REQUESTED",
    "AWAITING_PAYMENT",
    "PAID",
    "SHIPPING",
    "DELIVERED",
    "CONFIRMED",
    "CANCEL_REQUESTED",
    "CANCELED",
]);

function readTradePhase(value: unknown): TradePhase | undefined {
    const text = readString(value);

    if (!text || !TRADE_PHASE_SET.has(text)) {
        return undefined;
    }

    return text as TradePhase;
}

function parseTradeAction(body: unknown): TradeActionResult {
    if (!isRecord(body)) {
        throw new Error("거래 처리 응답 형식이 다릅니다.");
    }

    const tradeId = readTradeUuid(body.tradeId);
    const phase = readTradePhase(body.phase);
    const message = readString(body.message)?.trim() ?? "";

    if (!tradeId || !phase) {
        throw new Error("거래 처리 응답에 필수 값이 없습니다.");
    }

    return {
        tradeId,
        phase,
        message,
        productPriceAmount: readNumber(body.productPriceAmount),
        feeRatePercent: readNumber(body.feeRatePercent),
        feeAmount: readNumber(body.feeAmount),
        netAmount: readNumber(body.netAmount),
    };
}

export async function fetchTradeChatSnapshot(tradeId: string): Promise<TradeChatSnapshot> {
    const id = requireTradeUuid(tradeId, "거래 ID");
    const body = await requestTradeApi(`/api/v1/orders/${id}`);

    if (!isRecord(body)) {
        throw new Error("거래 상세 응답 형식이 다릅니다.");
    }

    const parsedTradeId = readTradeUuid(body.tradeId);
    const phase = readTradePhase(body.phase);
    const productId = readTradeUuid(body.productId);
    const productTitle = readString(body.productTitle)?.trim() ?? "";
    const productPrice = readNumber(body.productPriceAmount);

    if (
        !parsedTradeId ||
        !phase ||
        !productId ||
        productTitle === "" ||
        productPrice === undefined
    ) {
        throw new Error("거래 상세 응답에 필수 값이 없습니다.");
    }

    return {
        tradeId: parsedTradeId,
        phase,
        productId,
        productTitle,
        productPrice,
    };
}

function readTradeNickname(value: string, label: string): string {
    const nickname = value.trim();

    if (nickname === "") {
        throw new Error(`${label}이 없습니다.`);
    }

    if (nickname.length > 30) {
        throw new Error(`${label}은 30자까지입니다.`);
    }

    return nickname;
}

// POST /api/v1/orders. 구매자가 채팅방에서 판매 승인을 요청한다.
export async function requestTrade(input: {
    productId: string;
    chatRoomId: string;
    buyerNickname: string;
    sellerNickname: string;
}): Promise<TradeActionResult> {
    const body = await requestTradeApi("/api/v1/orders", {
        method: "POST",
        body: {
            productId: requireTradeUuid(input.productId, "상품 ID"),
            chatRoomId: requireTradeUuid(input.chatRoomId, "채팅방 ID"),
            buyerNickname: readTradeNickname(input.buyerNickname, "구매자 닉네임"),
            sellerNickname: readTradeNickname(input.sellerNickname, "판매자 닉네임"),
        },
    });

    return parseTradeAction(body);
}

// POST /api/v1/orders/{tradeId}/accept. 판매자만, REQUESTED일 때. addressId 필수.
export async function acceptTrade(tradeId: string, addressId: string): Promise<TradeActionResult> {
    const body = await requestTradeApi(
        `/api/v1/orders/${requireTradeUuid(tradeId, "거래 ID")}/accept`,
        {
            method: "POST",
            body: {
                addressId: requireTradeUuid(addressId, "발송지 ID"),
            },
        },
    );

    return parseTradeAction(body);
}

// POST /api/v1/orders/{tradeId}/reject. 판매자만, REQUESTED일 때.
export async function rejectTrade(tradeId: string): Promise<TradeActionResult> {
    const body = await requestTradeApi(
        `/api/v1/orders/${requireTradeUuid(tradeId, "거래 ID")}/reject`,
        {
            method: "POST",
        },
    );

    return parseTradeAction(body);
}
