import { Suspense } from "react";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import type { Metadata } from "next";
import { OrdersPage } from "@/components/pages/OrdersPage";
import { parseOrderFilter, parseOrderTab } from "@/features/order/model/Order";

type OrdersRouteProps = {
    searchParams: Promise<{ tab?: string | string[]; filter?: string | string[] }>;
};

function readParam(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

export const metadata: Metadata = {
    title: "구매/판매 내역 · ReSpark",
};

export default function Page({ searchParams }: OrdersRouteProps) {
    return (
        <Suspense fallback={<PageSkeleton label="거래 내역을 불러오는 중" />}>
            <OrdersRoute searchParams={searchParams} />
        </Suspense>
    );
}

async function OrdersRoute({ searchParams }: OrdersRouteProps) {
    const params = await searchParams;
    const tab = parseOrderTab(readParam(params.tab));
    const filter = parseOrderFilter(readParam(params.filter));

    return <OrdersPage key={`${tab}-${filter}`} tab={tab} filter={filter} />;
}
