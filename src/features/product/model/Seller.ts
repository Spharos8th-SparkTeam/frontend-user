export type Seller = {
    id: string;
    name: string;
    handle: string;
    rating: number;
    sales: number;
    bio: string;
    city: string;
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
