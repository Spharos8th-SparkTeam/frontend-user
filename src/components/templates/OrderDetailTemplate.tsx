import type { ReactNode } from "react";
import Link from "@/components/atoms/AppLink";
import { Heading } from "@/components/atoms/Heading";
import { TradeStatusBadge } from "@/components/atoms/TradeStatusBadge";
import {
    ORDER_FILTER,
    getOrdersHref,
    type OrderFilter,
    type OrderTab,
    type TradeStatus,
} from "@/features/order/model/Order";

type OrderDetailTemplateProps = {
    tab: OrderTab;
    listFilter?: OrderFilter;
    status: TradeStatus;
    orderId: string;
    orderedAt: string;
    title: string;
    children: ReactNode;
    actions?: ReactNode;
};

export function OrderDetailTemplate({
    tab,
    listFilter = ORDER_FILTER.ALL,
    status,
    orderId,
    orderedAt,
    title,
    children,
    actions,
}: OrderDetailTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-4xl flex-col gap-8 pt-8 pb-16">
            <header className="flex flex-col gap-4">
                <Link
                    href={getOrdersHref(tab, listFilter)}
                    className="text-sm font-medium text-[#6f6a63] hover:text-[#1c1917]"
                >
                    구매/판매 내역
                </Link>
                <div className="flex flex-wrap items-center gap-2">
                    <TradeStatusBadge status={status} />
                    <span className="text-sm text-[#6f6a63]">{orderId}</span>
                    <span className="text-sm text-[#6f6a63]">{orderedAt}</span>
                </div>
                <Heading level="h1" className="!text-[2rem] sm:!text-[2.5rem]">
                    {title}
                </Heading>
            </header>
            <div className="flex flex-col gap-6">{children}</div>
            {actions ? <div className="flex flex-col gap-4">{actions}</div> : null}
        </section>
    );
}
