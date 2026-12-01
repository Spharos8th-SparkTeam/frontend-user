import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderDetailPage } from "@/components/pages/OrderDetailPage";
import { getOrderById } from "@/features/order/api/GetOrderList";
import { parseOrderFilter } from "@/features/order/model/Order";

type OrderDetailRouteProps = {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ filter?: string | string[] }>;
};

function readParam(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({ params }: OrderDetailRouteProps): Promise<Metadata> {
    const { id } = await params;
    const order = getOrderById(id);

    return {
        title: order ? `${order.productTitle} · ReSpark` : "주문 상세 · ReSpark",
    };
}

export default function Page({ params, searchParams }: OrderDetailRouteProps) {
    return (
        <Suspense>
            <OrderDetailRoute params={params} searchParams={searchParams} />
        </Suspense>
    );
}

async function OrderDetailRoute({ params, searchParams }: OrderDetailRouteProps) {
    const { id } = await params;
    const query = await searchParams;
    const order = getOrderById(id);

    if (!order) {
        notFound();
    }

    return (
        <OrderDetailPage order={order} listFilter={parseOrderFilter(readParam(query.filter))} />
    );
}
