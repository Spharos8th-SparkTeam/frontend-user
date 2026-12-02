// URL 슬러그. 실제 상점/프로필 키는 회원 UUID다.
export const MY_SELLER_ID = "me";

// 목 상품·리뷰가 묶인 데모 상점. 소셜 목업 TEST_ACCOUNT.memberId와 같다.
export const DEMO_SHOP_SELLER_ID = "11111111-1111-1111-1111-111111111111";

export function resolveSellerId(sellerId: string): string {
    return sellerId === MY_SELLER_ID ? DEMO_SHOP_SELLER_ID : sellerId;
}

export function isMemberSeller(
    sellerId: string,
    memberId: string | undefined,
): boolean {
    if (!memberId) {
        return false;
    }

    return resolveSellerId(sellerId) === memberId;
}

export type Seller = {
    id: string;
    name: string;
    handle: string;
    rating: number;
    sales: number;
    bio: string;
    city: string;
    // API·공개 스냅샷 연동 전에도 선택적으로 쓸 수 있는 프로필 사진 URL
    imageUrl?: string;
};

export type ProductExtra = {
    id: string;
    sellerId: string;
    shippingFee: number;
    location: string;
    postedLabel: string;
};

export type ProductReview = {
    id: string;
    sellerId: string;
    productId: string;
    author: string;
    rating: number;
    text: string;
    createdAt: string;
};
