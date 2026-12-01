import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderDetailPage } from "@/components/pages/OrderDetailPage";
import { getOrderById } from "@/features/order/api/GetOrderList";

type OrderDetailRouteProps = {
    params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: OrderDetailRouteProps): Promise<Metadata> {
    const { id } = await params;
    const order = getOrderById(id);

    return {
        title: order ? `${order.productTitle} · ReSpark` : "주문 상세 · ReSpark",
    };
}

export default function Page({ params }: OrderDetailRouteProps) {
    return (
        <Suspense>
            <OrderDetailRoute params={params} />
        </Suspense>
    );
}

async function OrderDetailRoute({ params }: OrderDetailRouteProps) {
    const { id } = await params;
    const order = getOrderById(id);

    if (!order) {
        notFound();
    }

    return <OrderDetailPage order={order} />;
}
