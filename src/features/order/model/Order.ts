export const ORDER_TAB = {
    BUY: "buy",
    SALE: "sale",
} as const;

export type OrderTab = (typeof ORDER_TAB)[keyof typeof ORDER_TAB];

export const ORDER_FILTER = {
    ALL: "all",
    IN_PROGRESS: "inProgress",
    COMPLETED: "completed",
    CANCELLED: "cancelled",
} as const;

export type OrderFilter = (typeof ORDER_FILTER)[keyof typeof ORDER_FILTER];

// 구매: 진행 중 / 구매확정 / 거래 취소
// 판매: 배송중·배송 완료(진행중), 구매확정·정산 완료(거래완료), 거래 취소
export const TRADE_STATUS = {
    IN_PROGRESS: "진행 중",
    CONFIRMED: "구매확정",
    CANCELLED: "거래 취소",
    CANCEL_REQUESTED: "취소 요청 중",
    SHIPPING: "배송중",
    DELIVERED: "배송 완료",
    SETTLED: "정산 완료",
} as const;

export type TradeStatus = (typeof TRADE_STATUS)[keyof typeof TRADE_STATUS];

export const ORDER_LIST_ACTION = {
    CONFIRM: "confirm",
    CANCEL: "cancel",
} as const;

export type OrderListAction = (typeof ORDER_LIST_ACTION)[keyof typeof ORDER_LIST_ACTION];

export const ORDER_PAGE_SIZE = 25;

export type OrderParty = {
    id: string;
    name: string;
    handle: string;
    city: string;
};

export type Order = {
    id: string;
    tab: OrderTab;
    status: TradeStatus;
    phase?: string;
    orderedAt: string;
    productId: string;
    productTitle: string;
    productImageUrl: string;
    productDescription: string;
    quantity: number;
    price: number;
    // 거래 상세에 있으면 결제 서비스 GET /api/v1/payments/{paymentUuid}로 보강한다.
    paymentUuid?: string;
    paymentMethod?: string;
    // 화면 라벨. 결제 서비스 원장 코드는 paymentStatusCode에 둔다.
    paymentStatus?: string;
    paymentStatusCode?: string;
    // 구매/배송 거래의 paymentStatus 원본. PAID·REFUNDED 등.
    tradePaymentStatus?: string;
    paymentAmount?: number;
    paymentCurrencyCode?: string;
    paidAt?: string;
    paymentRefundedAt?: string;
    shippingAddress: string;
    shippingRecipientName?: string;
    shippingPhoneNumber?: string;
    shippingAddressLine?: string;
    shippingAddressDetail?: string;
    shippingCity?: string;
    shippingAdminArea?: string;
    shippingCountry?: string;
    shippingPostcode?: string;
    returnAddress?: string;
    customsCode: string;
    trackingNumber?: string;
    shippingFee?: number;
    feeAmount?: number;
    settlementAmount?: number;
    settlementStatus?: string;
    settlementCompletedAt?: string;
    cancelReason?: string;
    cancelMessage?: string;
    paymentCancelAmount?: number;
    paymentCancelStatus?: string;
    paymentCancelledAt?: string;
    counterparty: OrderParty;
};

export const ORDER_TAB_OPTIONS = [
    { value: ORDER_TAB.BUY, label: "구매 내역" },
    { value: ORDER_TAB.SALE, label: "판매 내역" },
] as const;

export const BUY_FILTER_OPTIONS = [
    { value: ORDER_FILTER.ALL, label: "전체" },
    { value: ORDER_FILTER.IN_PROGRESS, label: "진행 중" },
    { value: ORDER_FILTER.COMPLETED, label: "구매확정" },
    { value: ORDER_FILTER.CANCELLED, label: "거래 취소" },
] as const;

export const SALE_FILTER_OPTIONS = [
    { value: ORDER_FILTER.ALL, label: "전체" },
    { value: ORDER_FILTER.IN_PROGRESS, label: "진행중" },
    { value: ORDER_FILTER.COMPLETED, label: "거래완료" },
    { value: ORDER_FILTER.CANCELLED, label: "거래취소" },
] as const;

const BUY_IN_PROGRESS = new Set<TradeStatus>([
    TRADE_STATUS.IN_PROGRESS,
    TRADE_STATUS.SHIPPING,
    TRADE_STATUS.DELIVERED,
    TRADE_STATUS.CANCEL_REQUESTED,
]);
const BUY_COMPLETED = new Set<TradeStatus>([TRADE_STATUS.CONFIRMED]);
const SALE_IN_PROGRESS = new Set<TradeStatus>([
    TRADE_STATUS.IN_PROGRESS,
    TRADE_STATUS.SHIPPING,
    TRADE_STATUS.DELIVERED,
    TRADE_STATUS.CANCEL_REQUESTED,
]);
// 구매 확정은 거래완료 필터에 포함하고, 정산 완료는 정산 데이터가 있을 때만 SETTLED로 둔다.
const SALE_COMPLETED = new Set<TradeStatus>([TRADE_STATUS.CONFIRMED, TRADE_STATUS.SETTLED]);

export function getFilterOptions(tab: OrderTab) {
    return tab === ORDER_TAB.SALE ? SALE_FILTER_OPTIONS : BUY_FILTER_OPTIONS;
}

export function matchesOrderFilter(order: Order, filter: OrderFilter): boolean {
    if (filter === ORDER_FILTER.ALL) {
        return true;
    }

    if (filter === ORDER_FILTER.CANCELLED) {
        return order.status === TRADE_STATUS.CANCELLED;
    }

    if (order.tab === ORDER_TAB.BUY) {
        if (filter === ORDER_FILTER.IN_PROGRESS) {
            return BUY_IN_PROGRESS.has(order.status);
        }

        return BUY_COMPLETED.has(order.status);
    }

    if (filter === ORDER_FILTER.IN_PROGRESS) {
        return SALE_IN_PROGRESS.has(order.status);
    }

    return SALE_COMPLETED.has(order.status);
}

export function isRefundedTradePayment(order: Order): boolean {
    return order.tradePaymentStatus === "REFUNDED" || order.paymentStatusCode === "REFUNDED";
}

// 결제 원장 조회가 일시 실패해도 이미 확인한 환불 완료 표시를 유지한다.
export function keepConfirmedRefundedPayment(previous: Order | null, next: Order): Order {
    if (!previous || previous.id !== next.id) {
        return next;
    }

    const previousLedgerRefunded = previous.paymentStatusCode === "REFUNDED";
    const nextLedgerRefunded = next.paymentStatusCode === "REFUNDED";
    const previousTradeRefunded = previous.tradePaymentStatus === "REFUNDED";
    const nextTradeRefunded = next.tradePaymentStatus === "REFUNDED";
    const confirmedRefunded =
        previousLedgerRefunded || previousTradeRefunded || nextLedgerRefunded || nextTradeRefunded;

    if (!confirmedRefunded) {
        return next;
    }

    // 한 번 확인한 환불 완료 원장은 이후 조회 실패·지연으로 SUCCEEDED로 되돌리지 않는다.
    const keepLedger = previousLedgerRefunded && !nextLedgerRefunded;

    return {
        ...next,
        paymentUuid: next.paymentUuid ?? previous.paymentUuid,
        paymentMethod: next.paymentMethod ?? previous.paymentMethod,
        paymentStatus: keepLedger
            ? (previous.paymentStatus ?? next.paymentStatus)
            : next.paymentStatusCode
              ? next.paymentStatus
              : (previous.paymentStatus ?? next.paymentStatus),
        paymentStatusCode: keepLedger
            ? previous.paymentStatusCode
            : (next.paymentStatusCode ?? previous.paymentStatusCode),
        paymentAmount: next.paymentAmount ?? previous.paymentAmount,
        paymentCurrencyCode: next.paymentCurrencyCode ?? previous.paymentCurrencyCode,
        paidAt: next.paidAt ?? previous.paidAt,
        paymentRefundedAt: next.paymentRefundedAt ?? previous.paymentRefundedAt,
        paymentCancelledAt: next.paymentCancelledAt ?? previous.paymentCancelledAt,
        tradePaymentStatus: nextTradeRefunded
            ? next.tradePaymentStatus
            : previousTradeRefunded
              ? previous.tradePaymentStatus
              : (next.tradePaymentStatus ?? previous.tradePaymentStatus),
    };
}

export function applyRefundedPaymentStatus(order: Order): Order {
    if (order.paymentStatusCode === "REFUNDED") {
        return order;
    }

    return {
        ...order,
        paymentStatusCode: "REFUNDED",
        paymentStatus: "환불 완료",
    };
}

export function canConfirmPurchase(order: Order): boolean {
    if (order.tab !== ORDER_TAB.BUY) {
        return false;
    }

    if (isRefundedTradePayment(order)) {
        return false;
    }

    // 백엔드 구매 확정은 PAID/SHIPPING/DELIVERED만 받는다. 배송 완료 전 확정은 수령 확인으로 처리한다.
    if (order.phase === "PAID" || order.phase === "SHIPPING" || order.phase === "DELIVERED") {
        return true;
    }

    return (
        order.status === TRADE_STATUS.IN_PROGRESS ||
        order.status === TRADE_STATUS.SHIPPING ||
        order.status === TRADE_STATUS.DELIVERED
    );
}

export function canCancelTrade(order: Order): boolean {
    if (order.status === TRADE_STATUS.CONFIRMED || order.status === TRADE_STATUS.SETTLED) {
        return false;
    }

    if (
        order.status === TRADE_STATUS.CANCELLED ||
        order.status === TRADE_STATUS.CANCEL_REQUESTED ||
        order.phase === "CANCELED" ||
        order.phase === "CANCEL_REQUESTED"
    ) {
        return false;
    }

    // 구매확정 전 / 판매 진행중·배송완료까지 취소 요청 가능
    return (
        order.status === TRADE_STATUS.IN_PROGRESS ||
        order.status === TRADE_STATUS.SHIPPING ||
        order.status === TRADE_STATUS.DELIVERED
    );
}

export function canWriteReview(order: Order): boolean {
    return order.tab === ORDER_TAB.BUY && order.status === TRADE_STATUS.CONFIRMED;
}

export function canRegisterShipment(order: Order): boolean {
    if (isRefundedTradePayment(order) || order.tradePaymentStatus === "REFUND_PENDING") {
        return false;
    }

    // 운송장 등록은 판매자·결제 완료(PAID)만 받는다. 등록 뒤에는 SHIPPING이 된다.
    return order.tab === ORDER_TAB.SALE && order.phase === "PAID" && !order.trackingNumber;
}

export function parseOrderTab(value: string | null | undefined): OrderTab {
    return value === ORDER_TAB.SALE ? ORDER_TAB.SALE : ORDER_TAB.BUY;
}

export function parseOrderFilter(value: string | null | undefined): OrderFilter {
    if (
        value === ORDER_FILTER.IN_PROGRESS ||
        value === ORDER_FILTER.COMPLETED ||
        value === ORDER_FILTER.CANCELLED
    ) {
        return value;
    }

    return ORDER_FILTER.ALL;
}

export function getOrdersHref(tab: OrderTab, filter: OrderFilter = ORDER_FILTER.ALL): string {
    const params = new URLSearchParams();
    params.set("tab", tab);

    if (filter !== ORDER_FILTER.ALL) {
        params.set("filter", filter);
    }

    return `/orders?${params.toString()}`;
}

export function getOrderDetailHref(
    orderId: string,
    options?: { tab?: OrderTab; filter?: OrderFilter },
): string {
    const params = new URLSearchParams();

    if (options?.tab) {
        params.set("tab", options.tab);
    }

    if (options?.filter && options.filter !== ORDER_FILTER.ALL) {
        params.set("filter", options.filter);
    }

    const query = params.toString();

    return query ? `/orders/${orderId}?${query}` : `/orders/${orderId}`;
}

export function getOrderListActions(order: Order): OrderListAction[] {
    const actions: OrderListAction[] = [];

    if (canConfirmPurchase(order)) {
        actions.push(ORDER_LIST_ACTION.CONFIRM);
    }

    if (canCancelTrade(order)) {
        actions.push(ORDER_LIST_ACTION.CANCEL);
    }

    return actions;
}
