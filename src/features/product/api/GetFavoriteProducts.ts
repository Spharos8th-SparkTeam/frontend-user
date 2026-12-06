"use server";

import { getProductDetail } from "@/features/product/api/GetProductDetail";
import type { HomeProduct } from "@/features/product/api/GetProductApi";
import { PRODUCT_MOCK_LIST } from "@/features/product/mocks/ProductMock";
import type { Product } from "@/features/product/model/Product";

export type FavoriteProductLoadResult = {
    products: HomeProduct[];
    failedIds: string[];
};

function toHomeProductFromDetail(product: Product): HomeProduct {
    return {
        id: product.id,
        title: product.title,
        imageUrl: product.imageUrl,
        category: product.category,
        price: product.price,
        saleStatus: product.saleStatus,
        likes: product.likes,
    };
}

type ResolveFavoriteResult =
    | { status: "ok"; product: HomeProduct }
    | { status: "missing" }
    | { status: "error"; productId: string };

async function resolveFavoriteProduct(productId: string): Promise<ResolveFavoriteResult> {
    const trimmed = productId.trim();

    if (trimmed === "") {
        return { status: "missing" };
    }

    try {
        const detail = await getProductDetail(trimmed);

        if (detail) {
            return { status: "ok", product: toHomeProductFromDetail(detail.product) };
        }
    } catch {
        // 통신·응답 오류는 404(없음)와 구분해 재시도할 수 있게 남긴다.
        return { status: "error", productId: trimmed };
    }

    const mock = PRODUCT_MOCK_LIST.find((product) => product.id === trimmed);

    return mock ? { status: "ok", product: toHomeProductFromDetail(mock) } : { status: "missing" };
}

// 찜 ID 순서(최신 우선)를 유지한 채 카드용 상품을 모은다. 없는 상품은 건너뛴다.
export async function loadFavoriteProducts(
    productIds: string[],
): Promise<FavoriteProductLoadResult> {
    const uniqueIds: string[] = [];
    const seen = new Set<string>();

    for (const productId of productIds) {
        const trimmed = productId.trim();

        if (trimmed === "" || seen.has(trimmed)) {
            continue;
        }

        seen.add(trimmed);
        uniqueIds.push(trimmed);
    }

    const resolved = await Promise.all(uniqueIds.map((productId) => resolveFavoriteProduct(productId)));
    const products: HomeProduct[] = [];
    const failedIds: string[] = [];

    for (const item of resolved) {
        if (item.status === "ok") {
            products.push(item.product);
            continue;
        }

        if (item.status === "error") {
            failedIds.push(item.productId);
        }
    }

    return { products, failedIds };
}
