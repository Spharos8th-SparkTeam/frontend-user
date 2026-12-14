"use server";

import { findProductCardById } from "@/features/product/api/GetProductApi";

export type CurrentProductCard = {
    title: string;
    imageUrl: string;
    price: number;
};

// 주문·결제 표시용. 제목·썸네일은 캐시·목록 첫 페이지로 읽고, 없으면 호출 측이 거래 스냅샷을 유지한다.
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
