"use server";

// 구매/배송 서비스는 브라우저 CORS를 열지 않는다. 주문 화면은 이 서버 함수로만 호출한다.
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

function readTradeApiUrl(): string {
    const url = process.env.TRADE_API_URL?.trim().replace(/\/$/, "");

    if (!url) {
        throw new Error("TRADE_API_URL이 없습니다.");
    }

    return url;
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

async function requestTradeApi(path: string, memberId: string): Promise<unknown> {
    let response: Response;

    try {
        response = await fetch(`${readTradeApiUrl()}${path}`, {
            headers: {
                "X-Member-UUID": memberId,
            },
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

function mapTradePhaseToStatus(phase: TradePhase, tab: OrderTab): TradeStatus {
    if (phase === "CANCELED") {
        return TRADE_STATUS.CANCELLED;
    }

    if (phase === "CONFIRMED") {
        return tab === ORDER_TAB.SALE ? TRADE_STATUS.SETTLED : TRADE_STATUS.CONFIRMED;
    }

    if (phase === "DELIVERED") {
        return TRADE_STATUS.DELIVERED;
    }

    if (phase === "SHIPPING") {
        return TRADE_STATUS.SHIPPING;
    }

    // REQUESTED, AWAITING_PAYMENT, PAID, CANCEL_REQUESTED 등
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
        status: mapTradePhaseToStatus(phase, tab),
        phase,
        orderedAt: formatDate(createdAt),
        productId,
        productTitle,
        productImageUrl: resolveProductImageUrl(thumbnailKey),
        productDescription: "",
        quantity: 1,
        price,
        paymentMethod: "-",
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
    const confirmedAt = formatDateTime(readString(value.confirmedAt) ?? null);

    if (!tradeId || !productId || !productTitle || price === undefined || !phase) {
        throw new Error("거래 상세 응답에 필수 값이 없습니다.");
    }

    const tab = resolveDetailTab(preferredTab, memberId, buyerId, sellerId);
    const status = mapTradePhaseToStatus(phase, tab);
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
        paymentMethod: readString(value.paymentStatus) ?? "-",
        paidAt,
        shippingAddress,
        customsCode: "-",
        shippingFee: deliveryFee,
        settlementAmount: tab === ORDER_TAB.SALE ? price : undefined,
        settlementStatus:
            tab === ORDER_TAB.SALE
                ? status === TRADE_STATUS.SETTLED
                    ? "정산 완료"
                    : "정산대기"
                : undefined,
        settlementCompletedAt:
            tab === ORDER_TAB.SALE && status === TRADE_STATUS.SETTLED ? confirmedAt : undefined,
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

export async function fetchPurchaseTradeList(memberId: string): Promise<Order[]> {
    const body = await requestTradeApi("/api/v1/orders", memberId);

    if (!Array.isArray(body)) {
        throw new Error("구매 내역 응답 형식이 다릅니다.");
    }

    return parseSummaryList(body, ORDER_TAB.BUY);
}

export async function fetchSellTradeList(memberId: string): Promise<Order[]> {
    const body = await requestTradeApi("/api/v1/orders/sell", memberId);

    if (!Array.isArray(body)) {
        throw new Error("판매 내역 응답 형식이 다릅니다.");
    }

    return parseSummaryList(body, ORDER_TAB.SALE);
}

export async function fetchTradeDetail(
    tradeId: string,
    memberId: string,
    tab: OrderTab,
): Promise<Order> {
    const body = await requestTradeApi(`/api/v1/orders/${tradeId}`, memberId);

    return parseDetail(body, tab, memberId);
}
