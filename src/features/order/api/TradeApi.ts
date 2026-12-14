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

    throw new Error("로그인한 회원으로만 주문을 처리할 수 있습니다.");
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
    // Access Token을 먼저 요구한다. 비서명 세션 UUID만으로는 Gateway 호출을 열지 않는다.
    const authorization = await readAuthAccessToken();

    if (!authorization) {
        throw new Error("로그인이 필요합니다.");
    }

    await readTradeMemberUuid();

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

function requireTradeUuid(tradeId: string): string {
    const trimmed = tradeId.trim();

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
        throw new Error("거래 ID 형식이 올바르지 않습니다.");
    }

    return trimmed;
}

export type CancelReason = {
    reasonCode: string;
    label: string;
    sortOrder: number;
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

export type ShipmentStatus = "READY" | "SHIPPED" | "DELIVERED";

export type ShipmentCheckpoint = {
    statusCode: string;
    description: string;
    occurredAt?: string;
};

export type ShipmentDetail = {
    shipmentId: string;
    tradeId: string;
    courierName: string;
    trackingNumber: string;
    status: ShipmentStatus;
    statusLabel: string;
    shippedAt?: string;
    deliveredAt?: string;
    checkpoints: ShipmentCheckpoint[];
};

const SHIPMENT_STATUS_LABEL: Record<ShipmentStatus, string> = {
    READY: "배송 준비",
    SHIPPED: "배송중",
    DELIVERED: "배송 완료",
};

function parseTradeAction(value: unknown, fallbackMessage: string): TradeActionResult {
    if (!isRecord(value)) {
        throw new Error("거래 처리 응답 형식이 다릅니다.");
    }

    const tradeId = readString(value.tradeId);
    const phase = readString(value.phase) as TradePhase | undefined;
    const message = readString(value.message)?.trim() || fallbackMessage;

    if (!tradeId || !phase) {
        throw new Error("거래 처리 응답에 필수 값이 없습니다.");
    }

    return {
        tradeId,
        phase,
        message,
        productPriceAmount: readNumber(value.productPriceAmount),
        feeRatePercent: readNumber(value.feeRatePercent),
        feeAmount: readNumber(value.feeAmount),
        netAmount: readNumber(value.netAmount),
    };
}

function requireTradeNickname(value: string, label: string): string {
    const nickname = value.trim();

    if (nickname === "") {
        throw new Error(`${label} 닉네임이 없습니다.`);
    }

    if (nickname.length > 30) {
        throw new Error(`${label} 닉네임은 30자까지입니다.`);
    }

    return nickname;
}

function parseCancelReason(value: unknown): CancelReason | undefined {
    if (!isRecord(value)) {
        return undefined;
    }

    const reasonCode = readString(value.reasonCode)?.trim();
    const label = readString(value.label)?.trim();
    const sortOrder = readNumber(value.sortOrder);

    if (!reasonCode || !label || sortOrder === undefined) {
        return undefined;
    }

    return { reasonCode, label, sortOrder };
}

function parseShipmentStatus(value: unknown): ShipmentStatus | undefined {
    const status = readString(value)?.trim();

    if (status === "READY" || status === "SHIPPED" || status === "DELIVERED") {
        return status;
    }

    return undefined;
}

function parseShipmentCheckpoint(value: unknown): ShipmentCheckpoint | undefined {
    if (!isRecord(value)) {
        return undefined;
    }

    const statusCode = readString(value.statusCode)?.trim();
    const description = readString(value.description)?.trim();

    if (!statusCode || !description) {
        return undefined;
    }

    return {
        statusCode,
        description,
        occurredAt: readDateTime(value.occurredAt),
    };
}

function parseShipment(value: unknown): ShipmentDetail {
    if (!isRecord(value)) {
        throw new Error("배송 조회 응답 형식이 다릅니다.");
    }

    const shipmentId = readString(value.shipmentId)?.trim();
    const tradeId = readString(value.tradeId)?.trim();
    const courierName = readString(value.courierName)?.trim();
    const trackingNumber = readString(value.trackingNumber)?.trim();
    const status = parseShipmentStatus(value.status);

    if (!shipmentId || !tradeId || !courierName || !trackingNumber || !status) {
        throw new Error("배송 조회 응답에 필수 값이 없습니다.");
    }

    const checkpoints = Array.isArray(value.checkpoints)
        ? value.checkpoints
              .map(parseShipmentCheckpoint)
              .filter((checkpoint): checkpoint is ShipmentCheckpoint => checkpoint !== undefined)
        : [];

    return {
        shipmentId,
        tradeId,
        courierName,
        trackingNumber,
        status,
        statusLabel: SHIPMENT_STATUS_LABEL[status],
        shippedAt: readDateTime(value.shippedAt),
        deliveredAt: readDateTime(value.deliveredAt),
        checkpoints,
    };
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

// Jackson이 ISO 문자열 또는 [년,월,일,시,분] 배열로 줄 수 있다.
function readDateTime(value: unknown): string | undefined {
    if (typeof value === "string") {
        return formatDateTime(value);
    }

    if (!Array.isArray(value) || value.length < 3) {
        return undefined;
    }

    const parts = value.map((part) => (typeof part === "number" ? part : Number(part)));

    if (parts.slice(0, 3).some((part) => !Number.isFinite(part))) {
        return undefined;
    }

    const date = new Date(
        parts[0],
        parts[1] - 1,
        parts[2],
        Number.isFinite(parts[3]) ? parts[3] : 0,
        Number.isFinite(parts[4]) ? parts[4] : 0,
        Number.isFinite(parts[5]) ? parts[5] : 0,
    );

    if (Number.isNaN(date.getTime())) {
        return undefined;
    }

    return formatDateTime(date.toISOString());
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

    const shippingAddressLine = readString(value.buyerAddressLine)?.trim();
    const shippingAddressDetail = readString(value.buyerAddressDetail)?.trim();
    const shippingPostcode = readString(value.buyerPostcode)?.trim();
    const shippingAddress = buildAddress(
        shippingAddressLine ?? null,
        shippingAddressDetail ?? null,
        shippingPostcode ?? null,
    );
    const shippingRecipientName = readString(value.buyerRecipientName)?.trim();
    const shippingPhoneNumber = readString(value.buyerPhoneNumber)?.trim();
    const shippingCity = readString(value.buyerCity)?.trim();
    const shippingAdminArea = readString(value.buyerAdminArea)?.trim();
    const shippingCountry = readString(value.buyerCountry)?.trim();
    const customsClearanceCode = readString(value.customsClearanceCode)?.trim();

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
        shippingRecipientName: shippingRecipientName || undefined,
        shippingPhoneNumber: shippingPhoneNumber || undefined,
        shippingAddressLine: shippingAddressLine || undefined,
        shippingAddressDetail: shippingAddressDetail || undefined,
        shippingCity: shippingCity || undefined,
        shippingAdminArea: shippingAdminArea || undefined,
        shippingCountry: shippingCountry || undefined,
        shippingPostcode: shippingPostcode || undefined,
        customsCode: customsClearanceCode || "-",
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

// POST /api/v1/orders. 구매 신청. body: productId, chatRoomId, buyerNickname, sellerNickname.
export async function requestTrade(input: {
    productId: string;
    chatRoomId: string;
    buyerNickname: string;
    sellerNickname: string;
}): Promise<TradeActionResult> {
    const body = await requestTradeApi("/api/v1/orders", {
        method: "POST",
        body: {
            productId: requireTradeUuid(input.productId),
            chatRoomId: requireTradeUuid(input.chatRoomId),
            buyerNickname: requireTradeNickname(input.buyerNickname, "구매자"),
            sellerNickname: requireTradeNickname(input.sellerNickname, "판매자"),
        },
    });

    return parseTradeAction(body, "구매를 신청했습니다");
}

// POST /api/v1/orders/{tradeId}/buyer-address. 구매자만. AWAITING_PAYMENT이고 Checkout 연결 전에만 저장한다.
export async function saveTradeBuyerAddress(
    tradeId: string,
    addressId: string,
): Promise<TradeActionResult> {
    const body = await requestTradeApi(
        `/api/v1/orders/${requireTradeUuid(tradeId)}/buyer-address`,
        {
            method: "POST",
            body: {
                addressId: requireTradeUuid(addressId),
            },
        },
    );

    return parseTradeAction(body, "구매자 배송지가 저장되었습니다");
}

export type TradePaymentBindResult = TradeActionResult & {
    applied: boolean;
};

function parseTradePaymentBind(value: unknown): TradePaymentBindResult {
    const result = parseTradeAction(value, "결제 요청이 거래에 연결되었습니다");
    const applied = isRecord(value) ? value.applied === true : false;

    if (!applied) {
        throw new Error(result.message || "결제 요청을 거래에 연결하지 못했습니다.");
    }

    return {
        ...result,
        applied,
    };
}

function isTradeRouteMissing(error: unknown): boolean {
    return error instanceof Error && /응답 404\./.test(error.message);
}

// POST /api/v1/internal/orders/{tradeId}/payment-bound. Checkout URL 반환 전에 paymentUuid를 거래에 연결한다.
// Gateway develop 비즈니스 라우팅은 /api/v1/orders/**만 열어 두어, 404이면 서비스 접두 경로로 재시도한다.
export async function bindTradePayment(input: {
    tradeId: string;
    paymentUuid: string;
    previousPaymentUuid?: string;
}): Promise<TradePaymentBindResult> {
    const tradeId = requireTradeUuid(input.tradeId);
    const paymentUuid = requireTradeUuid(input.paymentUuid);
    const previousPaymentUuid = input.previousPaymentUuid?.trim();
    const body = {
        paymentUuid,
        ...(previousPaymentUuid && previousPaymentUuid !== paymentUuid
            ? { previousPaymentUuid: requireTradeUuid(previousPaymentUuid) }
            : {}),
    };
    const canonicalPath = `/api/v1/internal/orders/${tradeId}/payment-bound`;
    const gatewayPrefixPath = `/backend-purchase-delivery/api/v1/internal/orders/${tradeId}/payment-bound`;

    try {
        return parseTradePaymentBind(
            await requestTradeApi(canonicalPath, {
                method: "POST",
                body,
            }),
        );
    } catch (error) {
        if (!isTradeRouteMissing(error)) {
            throw error;
        }
    }

    return parseTradePaymentBind(
        await requestTradeApi(gatewayPrefixPath, {
            method: "POST",
            body,
        }),
    );
}

// POST /api/v1/orders/{tradeId}/accept. 판매자만. body: addressId.
export async function acceptTrade(tradeId: string, addressId: string): Promise<TradeActionResult> {
    const body = await requestTradeApi(`/api/v1/orders/${requireTradeUuid(tradeId)}/accept`, {
        method: "POST",
        body: {
            addressId: requireTradeUuid(addressId),
        },
    });

    return parseTradeAction(body, "구매를 수락했습니다");
}

// POST /api/v1/orders/{tradeId}/reject. 판매자만. REQUESTED만.
export async function rejectTrade(tradeId: string): Promise<TradeActionResult> {
    const body = await requestTradeApi(`/api/v1/orders/${requireTradeUuid(tradeId)}/reject`, {
        method: "POST",
    });

    return parseTradeAction(body, "구매 신청을 거절했습니다");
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

export type TradeCountSummary = {
    purchaseCount: number;
    saleCount: number;
};

function readCount(value: unknown): number | undefined {
    const parsed = readNumber(value);

    if (parsed === undefined || parsed < 0) {
        return undefined;
    }

    return Math.trunc(parsed);
}

export async function fetchTradeCounts(): Promise<TradeCountSummary> {
    const body = await requestTradeApi("/api/v1/orders/counts");

    if (!isRecord(body)) {
        throw new Error("구매·판매 건수 응답 형식이 다릅니다.");
    }

    const purchaseCount = readCount(body.purchaseCount);
    const saleCount = readCount(body.saleCount);

    if (purchaseCount === undefined || saleCount === undefined) {
        throw new Error("구매·판매 건수 응답에 필수 값이 없습니다.");
    }

    return {
        purchaseCount,
        saleCount,
    };
}

export async function fetchTradeDetail(tradeId: string, tab: OrderTab): Promise<Order> {
    const memberId = await readTradeMemberUuid();
    const body = await requestTradeApi(`/api/v1/orders/${requireTradeUuid(tradeId)}`);

    return parseDetail(body, tab, memberId);
}

// GET /api/v1/cancel-reasons. sortOrder 오름차순, 없으면 빈 배열.
export async function fetchCancelReasons(): Promise<CancelReason[]> {
    const body = await requestTradeApi("/api/v1/cancel-reasons");

    if (!Array.isArray(body)) {
        throw new Error("취소 사유 응답 형식이 다릅니다.");
    }

    return body
        .map(parseCancelReason)
        .filter((reason): reason is CancelReason => reason !== undefined)
        .sort((left, right) => left.sortOrder - right.sortOrder);
}

// POST /api/v1/orders/{tradeId}/confirm. 구매자만, PAID/SHIPPING/DELIVERED.
export async function confirmTrade(tradeId: string): Promise<TradeActionResult> {
    const body = await requestTradeApi(`/api/v1/orders/${requireTradeUuid(tradeId)}/confirm`, {
        method: "POST",
    });

    return parseTradeAction(body, "구매가 확정되었습니다");
}

// GET /api/v1/orders/{tradeId}/shipments. 당사자만. 배송이 없으면 404 SHIPMENT_NOT_FOUND.
export async function fetchTradeShipment(tradeId: string): Promise<ShipmentDetail> {
    const body = await requestTradeApi(`/api/v1/orders/${requireTradeUuid(tradeId)}/shipments`);

    return parseShipment(body);
}

// POST /api/v1/orders/{tradeId}/shipments. 판매자만, PAID일 때. 등록 후 SHIPPING.
export async function registerTradeShipment(
    tradeId: string,
    input: { courierName: string; trackingNumber: string },
): Promise<ShipmentDetail> {
    const courierName = input.courierName.trim();
    const trackingNumber = input.trackingNumber.trim();

    if (courierName === "") {
        throw new Error("택배사 이름을 입력해 주세요.");
    }

    if (courierName.length > 50) {
        throw new Error("택배사 이름은 50자까지입니다.");
    }

    if (trackingNumber === "") {
        throw new Error("운송장 번호를 입력해 주세요.");
    }

    if (trackingNumber.length > 64) {
        throw new Error("운송장 번호는 64자까지입니다.");
    }

    const body = await requestTradeApi(`/api/v1/orders/${requireTradeUuid(tradeId)}/shipments`, {
        method: "POST",
        body: {
            courierName,
            trackingNumber,
        },
    });

    return parseShipment(body);
}

// POST /api/v1/orders/{tradeId}/cancel. 당사자만. 결제 후는 CANCEL_REQUESTED.
export async function cancelTrade(
    tradeId: string,
    input: { cancelReasonCode: string; cancelDetail?: string },
): Promise<TradeActionResult> {
    const cancelReasonCode = input.cancelReasonCode.trim();
    const cancelDetail = input.cancelDetail?.trim();

    if (cancelReasonCode === "") {
        throw new Error("취소 사유를 선택해 주세요.");
    }

    const body = await requestTradeApi(`/api/v1/orders/${requireTradeUuid(tradeId)}/cancel`, {
        method: "POST",
        body: {
            cancelReasonCode,
            ...(cancelDetail ? { cancelDetail } : {}),
        },
    });

    return parseTradeAction(body, "취소 요청이 접수되었습니다");
}
