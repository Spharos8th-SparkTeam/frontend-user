"use server";

import { findProductCardsByIds } from "@/features/product/api/GetProductApi";

export type CurrentProductCard = {
    title: string;
    imageUrl: string;
    price: number;
};

// 주문·결제 표시용. 제목·썸네일은 현재 상품 목록 값을 읽고, 금액은 호출 측이 스냅샷을 유지한다.
export async function readCurrentProductCard(
    productId: string,
): Promise<CurrentProductCard | null> {
    const trimmed = productId.trim();

    if (trimmed === "") {
        return null;
    }

    const found = await findProductCardsByIds([trimmed]);
    const product = found.get(trimmed);

    if (!product) {
        return null;
    }

    return {
        title: product.title.trim(),
        imageUrl: product.imageUrl.trim(),
        price: product.price,
    };
}
