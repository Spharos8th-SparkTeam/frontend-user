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

export const TRADE_STATUS = {
    IN_PROGRESS: "결제/진행 중",
    COMPLETED: "거래 완료",
    CANCELLED: "거래취소",
    PAID: "결제완료",
    SHIPPING: "배송중",
    DELIVERED: "배송완료",
    CONFIRMED: "구매확정",
} as const;

export type TradeStatus = (typeof TRADE_STATUS)[keyof typeof TRADE_STATUS];

export const ORDER_LIST_ACTION = {
    TRACK: "track",
    CONFIRM: "confirm",
    REGISTER_TRACKING: "registerTracking",
} as const;

export type OrderListAction = (typeof ORDER_LIST_ACTION)[keyof typeof ORDER_LIST_ACTION];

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
    orderedAt: string;
    productId: string;
    productTitle: string;
    productImageUrl: string;
    productDescription: string;
    quantity: number;
    price: number;
    paymentMethod: string;
    shippingAddress: string;
    customsCode: string;
    trackingNumber?: string;
    settlementAmount?: number;
    settlementLabel?: string;
    counterparty: OrderParty;
    listAction?: OrderListAction;
    confirmHint?: boolean;
};

export const ORDER_TAB_OPTIONS = [
    { value: ORDER_TAB.BUY, label: "구매 내역" },
    { value: ORDER_TAB.SALE, label: "판매 내역" },
] as const;

export const ORDER_FILTER_OPTIONS = [
    { value: ORDER_FILTER.ALL, label: "전체" },
    { value: ORDER_FILTER.IN_PROGRESS, label: "거래 진행 중" },
    { value: ORDER_FILTER.COMPLETED, label: "거래 완료" },
    { value: ORDER_FILTER.CANCELLED, label: "거래 취소" },
] as const;

const IN_PROGRESS_STATUS_SET = new Set<TradeStatus>([
    TRADE_STATUS.IN_PROGRESS,
    TRADE_STATUS.PAID,
    TRADE_STATUS.SHIPPING,
    TRADE_STATUS.DELIVERED,
]);

const COMPLETED_STATUS_SET = new Set<TradeStatus>([
    TRADE_STATUS.COMPLETED,
    TRADE_STATUS.CONFIRMED,
]);

export function matchesOrderFilter(order: Order, filter: OrderFilter): boolean {
    if (filter === ORDER_FILTER.ALL) {
        return true;
    }

    if (filter === ORDER_FILTER.IN_PROGRESS) {
        return IN_PROGRESS_STATUS_SET.has(order.status);
    }

    if (filter === ORDER_FILTER.COMPLETED) {
        return COMPLETED_STATUS_SET.has(order.status);
    }

    return order.status === TRADE_STATUS.CANCELLED;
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

export function getOrderDetailHref(orderId: string): string {
    return `/orders/${orderId}`;
}

export function formatOrderDate(value: string): string {
    return value;
}
