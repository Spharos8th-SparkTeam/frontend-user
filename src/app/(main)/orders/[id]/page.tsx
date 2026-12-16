import { Suspense } from "react";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import type { Metadata } from "next";
import { OrderDetailPage } from "@/components/pages/OrderDetailPage";
import { parseOrderFilter, parseOrderTab } from "@/features/order/model/Order";

type OrderDetailRouteProps = {
    params: Promise<{ id: string }>;
    searchParams: Promise<{
        tab?: string | string[];
        filter?: string | string[];
        paymentUuid?: string | string[];
    }>;
};

function readParam(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({ params }: OrderDetailRouteProps): Promise<Metadata> {
    const { id } = await params;

    return {
        title: `주문 상세 · ReSpark`,
        description: `거래 ${id}`,
    };
}

export default function Page({ params, searchParams }: OrderDetailRouteProps) {
    return (
        <Suspense fallback={<PageSkeleton label="주문 상세를 불러오는 중" />}>
            <OrderDetailRoute params={params} searchParams={searchParams} />
        </Suspense>
    );
}

async function OrderDetailRoute({ params, searchParams }: OrderDetailRouteProps) {
    const { id } = await params;
    const query = await searchParams;
    const tab = parseOrderTab(readParam(query.tab));
    const listFilter = parseOrderFilter(readParam(query.filter));
    const paymentUuid = readParam(query.paymentUuid)?.trim() || undefined;

    return (
        <OrderDetailPage orderId={id} tab={tab} listFilter={listFilter} paymentUuid={paymentUuid} />
    );
}
