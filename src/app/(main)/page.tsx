import { Suspense } from "react";
import { connection } from "next/server";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import { HomePage } from "@/components/pages/HomePage";
import { getMainNewProducts, getMainPopularProducts } from "@/features/product/api/GetProductApi";

export default function Page() {
    return (
        <Suspense fallback={<PageSkeleton label="상품을 불러오는 중" />}>
            <HomeRoute />
        </Suspense>
    );
}

async function HomeRoute() {
    // cacheComponents prerender에서 AbortSignal.timeout(Date.now) 충돌을 피한다.
    await connection();

    let popularProducts: Awaited<ReturnType<typeof getMainPopularProducts>> = [];
    let newProducts: Awaited<ReturnType<typeof getMainNewProducts>> = [];
    let loadError: string | undefined;

    try {
        [popularProducts, newProducts] = await Promise.all([
            getMainPopularProducts(),
            getMainNewProducts(),
        ]);
    } catch (error) {
        loadError = error instanceof Error ? error.message : "상품 목록을 불러오지 못했습니다.";
    }

    return (
        <HomePage
            popularProducts={popularProducts}
            newProducts={newProducts}
            loadError={loadError}
        />
    );
}
