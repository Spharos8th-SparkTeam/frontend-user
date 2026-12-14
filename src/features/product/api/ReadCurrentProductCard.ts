"use server";

import { findProductCardById } from "@/features/product/api/GetProductApi";

export type CurrentProductCard = {
    title: string;
    imageUrl: string;
    price: number;
};

// 주문·결제 표시용. 제목·썸네일은 ID 조회로 읽고, 금액은 호출 측이 스냅샷을 유지한다.
export async function readCurrentProductCard(
    productId: string,
): Promise<CurrentProductCard | null> {
    const trimmed = productId.trim();

    if (trimmed === "") {
        return null;
    }

    const product = await findProductCardById(trimmed);

    if (!product) {
        return null;
    }

    return {
        title: product.title.trim(),
        imageUrl: product.imageUrl.trim(),
        price: product.price,
    };
}
