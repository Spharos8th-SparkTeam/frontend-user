"use server";

import {
    fetchUserShopProductPage,
    type UserShopKind,
    type UserShopProductPage,
} from "@/features/product/api/GetProductApi";

export type LoadSellerShopProductPageResult =
    | { ok: true; page: UserShopProductPage }
    | { ok: false; message: string };

// 상점 탭 더 보기. 판매중(sell)·판매완료(sold) 커서 페이지를 이어서 읽는다.
export async function loadSellerShopProductPage(input: {
    userUuid: string;
    kind: UserShopKind;
    cursor?: string;
}): Promise<LoadSellerShopProductPageResult> {
    try {
        const page = await fetchUserShopProductPage(
            input.userUuid,
            input.kind,
            input.cursor,
        );

        return { ok: true, page };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "상점 상품을 불러오지 못했습니다.",
        };
    }
}
