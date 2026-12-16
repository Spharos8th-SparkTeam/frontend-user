"use server";

import {
    fetchPurchaseTradeList,
    fetchSellTradeList,
    fetchTradeDetail,
} from "@/features/order/api/TradeApi";
import {
    ORDER_PAGE_SIZE,
    ORDER_TAB,
    matchesOrderFilter,
    type Order,
    type OrderFilter,
    type OrderTab,
} from "@/features/order/model/Order";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { getPaymentDetail, isPaymentDetailConfigured } from "@/features/payment/api/PaymentApi";
import { readCurrentProductCard } from "@/features/product/api/ReadCurrentProductCard";

function sameUuid(left?: string, right?: string): boolean {
    return Boolean(left && right && left.trim().toLowerCase() === right.trim().toLowerCase());
}

function isPaymentAuthExpired(message: string): boolean {
    return message === AUTH_SESSION_EXPIRED_MESSAGE || message.includes("로그인");
}

export async function getOrderList(tab: OrderTab, filter: OrderFilter): Promise<Order[]> {
    const list =
        tab === ORDER_TAB.SALE ? await fetchSellTradeList() : await fetchPurchaseTradeList();

    return list.filter((order) => matchesOrderFilter(order, filter));
}

export async function getOrderPage(
    tab: OrderTab,
    filter: OrderFilter,
    page: number,
): Promise<{ items: Order[]; hasMore: boolean; total: number }> {
    const filtered = await getOrderList(tab, filter);
    const end = Math.max(page, 1) * ORDER_PAGE_SIZE;

    return {
        items: filtered.slice(0, end),
        hasMore: end < filtered.length,
        total: filtered.length,
    };
}

// 구매자 주문이고 paymentUuid가 있으면 결제 상세로 수단·금액·상태·일시를 보강한다.
// 판매자 조회·API 미설정·실패 시 거래 서비스 값을 유지한다.
// 바인딩 전 거래에 paymentUuid가 없으면, 호출 쪽이 넘긴 결제 UUID의 tradeUuid가 현재 주문과 같을 때만 보강한다.
async function withPaymentDetail(order: Order, paymentUuidHint?: string): Promise<Order> {
    if (order.tab !== ORDER_TAB.BUY) {
        return order;
    }

    const tradePaymentUuid = order.paymentUuid?.trim() || "";
    const hintedPaymentUuid = paymentUuidHint?.trim() || "";
    const paymentUuid = tradePaymentUuid || hintedPaymentUuid;

    if (!paymentUuid) {
        return order;
    }

    if (!(await isPaymentDetailConfigured())) {
        return order;
    }

    const payment = await getPaymentDetail(paymentUuid);

    if (!payment.ok) {
        if (isPaymentAuthExpired(payment.message)) {
            throw new Error(payment.message);
        }

        return order;
    }

    const { detail } = payment;

    // 거래에 UUID가 없을 때만 힌트를 쓴다. 서버 결제 원장의 tradeUuid가 현재 주문이 아니면 무시한다.
    if (!tradePaymentUuid && !sameUuid(detail.tradeUuid, order.id)) {
        return order;
    }

    return {
        ...order,
        paymentUuid: detail.paymentUuid,
        paymentMethod: detail.methodLabel,
        paymentStatus: detail.statusLabel,
        paymentStatusCode: detail.status,
        paymentAmount: detail.amount,
        paymentCurrencyCode: detail.currencyCode,
        // 결제 시도 생성 시각(createdAt)이 아니라 승인 시각만 결제 일시로 쓴다.
        paidAt: detail.approvedAt ?? order.paidAt,
        paymentCancelledAt: detail.canceledAt ?? order.paymentCancelledAt,
        paymentRefundedAt: detail.refundedAt ?? order.paymentRefundedAt,
        paymentCancelStatus:
            detail.status === "CANCELED" || detail.status === "REFUNDED"
                ? detail.statusLabel
                : order.paymentCancelStatus,
    };
}

async function withCurrentProductCard(order: Order): Promise<Order> {
    const card = await readCurrentProductCard(order.productId);

    if (!card) {
        return order;
    }

    return {
        ...order,
        productTitle: card.title || order.productTitle,
        productImageUrl: card.imageUrl || order.productImageUrl,
        // 주문 금액은 거래 스냅샷을 유지한다. 현재 상품가로 덮지 않는다.
        price: order.price,
    };
}

async function readTradeOrder(orderId: string, tab: OrderTab): Promise<Order | null> {
    try {
        return await fetchTradeDetail(orderId, tab);
    } catch (error) {
        if (error instanceof Error && /404|찾을 수 없|NOT_FOUND/i.test(error.message)) {
            return null;
        }

        throw error;
    }
}

export async function getTradeOrderById(orderId: string, tab: OrderTab): Promise<Order | null> {
    return await readTradeOrder(orderId, tab);
}

export async function getOrderById(
    orderId: string,
    tab: OrderTab,
    paymentUuidHint?: string,
): Promise<Order | null> {
    const order = await readTradeOrder(orderId, tab);

    if (!order) {
        return null;
    }

    const withPayment = await withPaymentDetail(order, paymentUuidHint);

    return await withCurrentProductCard(withPayment);
}
