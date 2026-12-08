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
import {
    getPaymentDetail,
    isPaymentDetailConfigured,
} from "@/features/payment/api/PaymentApi";

export async function getOrderList(tab: OrderTab, filter: OrderFilter): Promise<Order[]> {
    const list = tab === ORDER_TAB.SALE ? await fetchSellTradeList() : await fetchPurchaseTradeList();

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

// 구매자 주문이고 paymentUuid가 있으면 결제 상세로 수단·상태·일시를 보강한다.
// 판매자 조회·API 미설정·실패 시 거래 서비스 값을 유지한다.
async function withPaymentDetail(order: Order): Promise<Order> {
    if (order.tab !== ORDER_TAB.BUY || !order.paymentUuid) {
        return order;
    }

    if (!(await isPaymentDetailConfigured())) {
        return order;
    }

    const payment = await getPaymentDetail(order.paymentUuid);

    if (!payment.ok) {
        return order;
    }

    const { detail } = payment;

    return {
        ...order,
        paymentUuid: detail.paymentUuid,
        paymentMethod: detail.methodLabel,
        paymentStatus: detail.statusLabel,
        paymentAmount: detail.amount,
        paymentCurrencyCode: detail.currencyCode,
        paidAt: detail.approvedAt ?? detail.createdAt ?? order.paidAt,
        paymentCancelledAt: detail.canceledAt ?? order.paymentCancelledAt,
        paymentRefundedAt: detail.refundedAt ?? order.paymentRefundedAt,
        paymentCancelStatus:
            detail.status === "CANCELED" || detail.status === "REFUNDED"
                ? detail.statusLabel
                : order.paymentCancelStatus,
    };
}

export async function getOrderById(orderId: string, tab: OrderTab): Promise<Order | null> {
    try {
        const order = await fetchTradeDetail(orderId, tab);

        return await withPaymentDetail(order);
    } catch (error) {
        if (error instanceof Error && /404|찾을 수 없|NOT_FOUND/i.test(error.message)) {
            return null;
        }

        throw error;
    }
}
