import orderList from "@/features/order/mocks/orders.json";
import {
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

export function getOrderById(orderId: string): Order | null {
    return ORDER_MOCK_LIST.find((order) => order.id === orderId) ?? null;
}
