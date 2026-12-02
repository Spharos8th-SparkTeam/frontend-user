import { Suspense } from "react";
import { HomePage } from "@/components/pages/HomePage";
import { getMainNewProducts, getMainPopularProducts } from "@/features/product/api/GetProductApi";

export default function Page() {
    return (
        <Suspense fallback={<p className="text-sm text-[#6F675F]">상품을 불러오는 중</p>}>
            <HomeRoute />
        </Suspense>
    );
}

async function HomeRoute() {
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
