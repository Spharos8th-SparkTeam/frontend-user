import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductEditPage } from "@/components/pages/ProductEditPage";
import { getProductDetail } from "@/features/product/api/GetProductDetail";

type ProductEditRouteProps = {
    params: Promise<{ id: string }>;
};

export const metadata: Metadata = {
    title: "상품 수정 · ReSpark",
};

export default function Page({ params }: ProductEditRouteProps) {
    return (
        <Suspense>
            <ProductEditRoute params={params} />
        </Suspense>
    );
}

async function ProductEditRoute({ params }: ProductEditRouteProps) {
    const { id } = await params;
    const detail = await getProductDetail(id);

    if (!detail) {
        notFound();
    }

    return <ProductEditPage detail={detail} />;
}
