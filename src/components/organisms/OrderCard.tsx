"use client";

import Link from "next/link";
import NextImage from "next/image";
import { Button } from "@/components/atoms/Button";
import { Text } from "@/components/atoms/Text";
import { TradeStatusBadge } from "@/components/atoms/TradeStatusBadge";
import {
    ORDER_LIST_ACTION,
    ORDER_TAB,
    getOrderDetailHref,
    type Order,
    type OrderListAction,
} from "@/features/order/model/Order";
import { formatUsd } from "@/features/product/model/Product";

type OrderCardProps = {
    order: Order;
    onAction: (order: Order, action: OrderListAction) => void;
};

function getCounterpartyLabel(order: Order): string {
    if (order.tab === ORDER_TAB.BUY) {
        return `판매자 ${order.counterparty.name}`;
    }

    const settlement =
        order.settlementLabel && order.settlementAmount !== undefined
            ? ` · ${order.settlementLabel} ${formatUsd(order.settlementAmount)}`
            : "";

    return `구매자 ${order.counterparty.name}${settlement}`;
}

function getActionLabel(action: OrderListAction): string {
    if (action === ORDER_LIST_ACTION.TRACK) {
        return "배송 조회";
    }

    if (action === ORDER_LIST_ACTION.CONFIRM) {
        return "구매 확정";
    }

    return "운송장 등록";
}

export function OrderCard({ order, onAction }: OrderCardProps) {
    const detailHref = getOrderDetailHref(order.id);

    return (
        <article className="rounded-2xl border border-[#E7DFD6] bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <Link
                    href={detailHref}
                    className="relative h-24 w-24 shrink-0 overflow-hidden rounded-[18px] bg-[#F4EFE9]"
                >
                    <NextImage
                        src={order.productImageUrl}
                        alt={order.productTitle}
                        fill
                        sizes="96px"
                        className="object-cover"
                    />
                </Link>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <TradeStatusBadge status={order.status} />
                    </div>
                    <Link href={detailHref} className="mt-2 block">
                        <h3 className="text-base font-semibold tracking-[-0.02em] text-[#1C1917]">
                            {order.productTitle}
                        </h3>
                    </Link>
                    <Text variant="price" className="mt-1 text-[#1C1917]">
                        {formatUsd(order.price)}
                    </Text>
                    <p className="mt-2 text-sm text-[#6F675F]">{getCounterpartyLabel(order)}</p>
                    {order.confirmHint ? (
                        <p className="mt-2 text-sm text-[#8A8178]">
                            배송완료 후 5일이 지나면 자동 구매확정됩니다.
                        </p>
                    ) : null}
                    {order.listAction ? (
                        <div className="mt-4">
                            <Button
                                variant={
                                    order.listAction === ORDER_LIST_ACTION.CONFIRM
                                        ? "accent"
                                        : "secondary"
                                }
                                onClick={() => onAction(order, order.listAction!)}
                            >
                                {getActionLabel(order.listAction)}
                            </Button>
                        </div>
                    ) : null}
                </div>
            </div>
        </article>
    );
}
