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

export async function getOrderList(
    tab: OrderTab,
    filter: OrderFilter,
    memberId: string,
): Promise<Order[]> {
    const list =
        tab === ORDER_TAB.SALE
            ? await fetchSellTradeList(memberId)
            : await fetchPurchaseTradeList(memberId);

    return list.filter((order) => matchesOrderFilter(order, filter));
}

export async function getOrderPage(
    tab: OrderTab,
    filter: OrderFilter,
    page: number,
    memberId: string,
): Promise<{ items: Order[]; hasMore: boolean; total: number }> {
    const filtered = await getOrderList(tab, filter, memberId);
    const end = Math.max(page, 1) * ORDER_PAGE_SIZE;

    return {
        items: filtered.slice(0, end),
        hasMore: end < filtered.length,
        total: filtered.length,
    };
}

export async function getOrderById(
    orderId: string,
    memberId: string,
    tab: OrderTab,
): Promise<Order | null> {
    try {
        return await fetchTradeDetail(orderId, memberId, tab);
    } catch (error) {
        if (error instanceof Error && /404|찾을 수 없|NOT_FOUND/i.test(error.message)) {
            return null;
        }

        throw error;
    }
}
