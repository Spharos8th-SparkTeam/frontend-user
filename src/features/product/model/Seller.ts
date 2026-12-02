// 로그인한 회원의 상점을 가리키는 목 판매자 ID
export const MY_SELLER_ID = "me";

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
