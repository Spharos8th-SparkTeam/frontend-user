"use server";

import {
    UserShopRequestError,
    fetchUserShopProductPage,
    readUserShopKind,
    type UserShopKind,
    type UserShopProductPage,
    type UserShopRequestErrorReason,
} from "@/features/product/api/GetProductApi";

export type LoadSellerShopProductPageResult =
    | { ok: true; page: UserShopProductPage; kind: UserShopKind }
    | { ok: false; message: string; reason: UserShopRequestErrorReason };

// 상점 탭 더 보기. 판매중(sell)·판매완료(sold) 커서 페이지를 이어서 읽는다.
export async function loadSellerShopProductPage(input: {
    userUuid: string;
    kind: string;
    cursor?: string;
}): Promise<LoadSellerShopProductPageResult> {
    const kind = readUserShopKind(input.kind);

    if (!kind) {
        return {
            ok: false,
            reason: "invalid_kind",
            message: "지원하지 않는 상점 상품 목록입니다.",
        };
    }

    try {
        const page = await fetchUserShopProductPage(input.userUuid, kind, input.cursor);

        return { ok: true, page, kind };
    } catch (error) {
        if (error instanceof UserShopRequestError) {
            return {
                ok: false,
                reason: error.reason,
                message: error.message,
            };
        }

        return {
            ok: false,
            reason: "request_failed",
            message:
                error instanceof Error
                    ? error.message
                    : "상점 상품을 불러오지 못했습니다.",
        };
    }
}
