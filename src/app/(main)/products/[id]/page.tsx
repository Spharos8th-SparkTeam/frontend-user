import { Suspense } from "react";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ProductDetailPage } from "@/components/pages/ProductDetailPage";
import { getProductDetail } from "@/features/product/api/GetProductDetail";

type ProductRouteProps = {
    params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: ProductRouteProps): Promise<Metadata> {
    await connection();
    const { id } = await params;

    try {
        const detail = await getProductDetail(id);

        return {
            title: detail ? `${detail.product.title} · ReSpark` : "상품 상세 · ReSpark",
        };
    } catch {
        return {
            title: "상품 상세 · ReSpark",
        };
    }
}

export default function Page({ params }: ProductRouteProps) {
    return (
        <Suspense fallback={<PageSkeleton label="상품을 불러오는 중" />}>
            <ProductRoute params={params} />
        </Suspense>
    );
}

async function ProductRoute({ params }: ProductRouteProps) {
    // cacheComponents prerender에서 formatPostedLabel의 Date.now() 충돌을 피한다.
    await connection();

    const { id } = await params;
    const detail = await getProductDetail(id);

    if (!detail) {
        notFound();
    }

    return <ProductDetailPage detail={detail} />;
}
