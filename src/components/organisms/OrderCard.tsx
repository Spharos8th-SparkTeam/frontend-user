"use client";

import Link from "next/link";
import NextImage from "next/image";
import { Button } from "@/components/atoms/Button";
import { Text } from "@/components/atoms/Text";
import { TradeStatusBadge } from "@/components/atoms/TradeStatusBadge";
import {
    ORDER_LIST_ACTION,
    ORDER_TAB,
    canConfirmPurchase,
    getOrderDetailHref,
    getOrderListActions,
    type Order,
    type OrderFilter,
    type OrderListAction,
} from "@/features/order/model/Order";
import { formatUsd } from "@/features/product/model/Product";

type OrderCardProps = {
    order: Order;
    listFilter: OrderFilter;
    onAction: (order: Order, action: OrderListAction) => void;
};

function getCounterpartyLabel(order: Order): string {
    if (order.tab === ORDER_TAB.BUY) {
        return `판매자 ${order.counterparty.name}`;
    }

    const settlement =
        order.settlementStatus && order.settlementAmount !== undefined
            ? ` · ${order.settlementStatus} ${formatUsd(order.settlementAmount)}`
            : "";

    return `구매자 ${order.counterparty.name}${settlement}`;
}

export function OrderCard({ order, listFilter, onAction }: OrderCardProps) {
    const detailHref = getOrderDetailHref(order.id, {
        tab: order.tab,
        filter: listFilter,
    });
    const actions = getOrderListActions(order);

    return (
        <article className="flex h-full flex-col rounded-2xl border border-clay-line bg-white/90 shadow-clay-sm p-4">
            <Link
                href={detailHref}
                className="relative aspect-square w-full overflow-hidden rounded-[18px] bg-[#FFF0E8]"
            >
                {order.productImageUrl ? (
                    <NextImage
                        src={order.productImageUrl}
                        alt={order.productTitle}
                        fill
                        sizes="(max-width: 640px) 50vw, 180px"
                        className="object-cover"
                    />
                ) : null}
            </Link>
            <div className="mt-3 flex flex-wrap items-center gap-2">
                <TradeStatusBadge status={order.status} />
                {order.tab === ORDER_TAB.SALE ? (
                    <span className="text-xs text-[#6B678A]">{order.orderedAt}</span>
                ) : null}
            </div>
            <Link href={detailHref} className="mt-2 block">
                <h3 className="line-clamp-2 text-sm font-semibold tracking-[-0.02em] text-[#29264B]">
                    {order.productTitle}
                </h3>
            </Link>
            <Text variant="price" className="mt-1 text-[#29264B]">
                {formatUsd(order.price)}
            </Text>
            <p className="mt-2 text-xs leading-5 text-[#6B678A]">{getCounterpartyLabel(order)}</p>
            {order.tab === ORDER_TAB.BUY && canConfirmPurchase(order) ? (
                <p className="mt-2 text-xs leading-5 text-[#6B678A]">
                    배송완료 후 5일이 지나면 자동 구매확정됩니다.
                </p>
            ) : null}
            {actions.length > 0 ? (
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    {actions.map((action) => (
                        <Button
                            key={action}
                            variant={
                                action === ORDER_LIST_ACTION.CONFIRM ? "accent" : "secondary"
                            }
                            className="flex-1 text-xs"
                            onClick={() => onAction(order, action)}
                        >
                            {action === ORDER_LIST_ACTION.CONFIRM ? "구매 확정" : "거래 취소"}
                        </Button>
                    ))}
                </div>
            ) : null}
        </article>
    );
}
