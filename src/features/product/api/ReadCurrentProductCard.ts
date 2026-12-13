"use server";

import { findProductCardsByIds } from "@/features/product/api/GetProductApi";

export type CurrentProductCard = {
    title: string;
    imageUrl: string;
    price: number;
};

// 주문·결제 표시용. 거래 스냅샷 대신 현재 상품 목록 값을 읽는다.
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
