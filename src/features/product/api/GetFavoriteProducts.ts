"use server";

import { getProductDetail } from "@/features/product/api/GetProductDetail";
import type { HomeProduct } from "@/features/product/api/GetProductApi";
import { PRODUCT_MOCK_LIST } from "@/features/product/mocks/ProductMock";
import type { Product } from "@/features/product/model/Product";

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

async function resolveFavoriteProduct(productId: string): Promise<HomeProduct | undefined> {
    const trimmed = productId.trim();

    if (trimmed === "") {
        return undefined;
    }

    try {
        const detail = await getProductDetail(trimmed);

        if (detail) {
            return toHomeProductFromDetail(detail.product);
        }
    } catch {
        // 상세 API 실패 시 목업 ID 여부만 본다.
    }

    const mock = PRODUCT_MOCK_LIST.find((product) => product.id === trimmed);

    return mock ? toHomeProductFromDetail(mock) : undefined;
}

// 찜 ID 순서(최신 우선)를 유지한 채 카드용 상품을 모은다. 없는 상품은 건너뛴다.
export async function loadFavoriteProducts(productIds: string[]): Promise<HomeProduct[]> {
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

    for (const product of resolved) {
        if (product) {
            products.push(product);
        }
    }

    return products;
}
