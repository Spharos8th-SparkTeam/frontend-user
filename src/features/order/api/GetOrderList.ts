import orderList from "@/features/order/mocks/orders.json";
import {
    ORDER_PAGE_SIZE,
    matchesOrderFilter,
    type Order,
    type OrderFilter,
    type OrderTab,
} from "@/features/order/model/Order";

const ORDER_MOCK_LIST = orderList as Order[];

export function getOrderList(tab: OrderTab, filter: OrderFilter): Order[] {
    return ORDER_MOCK_LIST.filter(
        (order) => order.tab === tab && matchesOrderFilter(order, filter),
    );
}

export function getOrderPage(
    tab: OrderTab,
    filter: OrderFilter,
    page: number,
): { items: Order[]; hasMore: boolean; total: number } {
    const filtered = getOrderList(tab, filter);
    const end = Math.max(page, 1) * ORDER_PAGE_SIZE;

    return {
        items: filtered.slice(0, end),
        hasMore: end < filtered.length,
        total: filtered.length,
    };
}

export function getOrderById(orderId: string): Order | null {
    return ORDER_MOCK_LIST.find((order) => order.id === orderId) ?? null;
}
