import { getViewCount } from "@/features/product/api/GetHomeProductList";
import {
    applySellerPublicProfile,
    readSellerPublicProfile,
} from "@/features/product/api/SellerPublicProfileStore";
import { PRODUCT_MOCK_LIST } from "@/features/product/mocks/ProductMock";
import extraJson from "@/features/product/mocks/productExtras.json";
import reviewJson from "@/features/product/mocks/reviews.json";
import sellerJson from "@/features/product/mocks/sellers.json";
import type { Product } from "@/features/product/model/Product";
import {
    isMemberSellerId,
    resolveSellerId,
    type ProductExtra,
    type ProductReview,
    type Seller,
} from "@/features/product/model/Seller";

const SELLER_LIST = sellerJson as Seller[];
const EXTRA_LIST = extraJson as ProductExtra[];
const REVIEW_LIST = reviewJson as ProductReview[];

const sellerById = new Map(SELLER_LIST.map((seller) => [seller.id, seller]));
const extraByProductId = new Map(EXTRA_LIST.map((extra) => [extra.id, extra]));

export type ProductDetail = {
    product: Product;
    seller: Seller;
    reviews: ProductReview[];
    reviewCount: number;
    shippingFee: number;
    location: string;
    postedLabel: string;
    viewCount: number;
    images: string[];
};

export type SellerProfile = {
    seller: Seller;
    products: Product[];
    reviews: ProductReview[];
};

function pickSeller(productId: string): Seller {
    let hash = 0;

    for (let index = 0; index < productId.length; index += 1) {
        hash = (hash + productId.charCodeAt(index)) % SELLER_LIST.length;
    }

    return SELLER_LIST[hash];
}

function createFallbackSeller(sellerId: string): Seller {
    return {
        id: sellerId,
        name: "판매자",
        handle: "@member",
        rating: 0,
        sales: 0,
        bio: "",
        city: "",
    };
}

function findSeller(sellerId: string): Seller | undefined {
    const resolvedId = resolveSellerId(sellerId);

    return sellerById.get(resolvedId) ?? sellerById.get(sellerId);
}

// 공개 프로필 파일을 읽지 않고 상품 소유 판매자 ID만 구한다.
function resolveProductOwnerId(product: Product): string {
    const extra = extraByProductId.get(product.id);
    const sellerId = extra?.sellerId;

    if (sellerId) {
        return resolveSellerId(sellerId);
    }

    return resolveSellerId(pickSeller(product.id).id);
}

function resolveSeller(product: Product): Seller {
    const ownerId = resolveProductOwnerId(product);
    const seller = findSeller(ownerId);
    const resolved = seller ?? createFallbackSeller(ownerId);

    // 판매자 공개 프로필(사진 등)을 seller.imageUrl에 합친다.
    return applySellerPublicProfile(resolved);
}

function getPostedLabel(product: Product, extra: ProductExtra | undefined): string {
    if (extra?.postedLabel) {
        return extra.postedLabel;
    }

    const newest = PRODUCT_MOCK_LIST.reduce(
        (maxOrder, item) => Math.max(maxOrder, item.postedOrder),
        0,
    );
    const age = newest - product.postedOrder;

    if (age <= 0) {
        return "방금 전";
    }

    if (age < 6) {
        return `${age}시간 전`;
    }

    if (age < 12) {
        return "어제";
    }

    return `${age}일 전`;
}

function getSellerReviews(sellerId: string): ProductReview[] {
    const resolvedId = resolveSellerId(sellerId);

    return REVIEW_LIST.filter(
        (review) => resolveSellerId(review.sellerId) === resolvedId,
    );
}

export function getProductDetail(productId: string): ProductDetail | undefined {
    const product = PRODUCT_MOCK_LIST.find((item) => item.id === productId);

    if (!product) {
        return undefined;
    }

    const extra = extraByProductId.get(product.id);
    const seller = resolveSeller(product);
    const reviews = getSellerReviews(seller.id);

    return {
        product,
        seller,
        reviews,
        reviewCount: reviews.length,
        shippingFee: extra?.shippingFee ?? 3,
        location: extra?.location ?? `${seller.city} · 택배`,
        postedLabel: getPostedLabel(product, extra),
        viewCount: getViewCount(product.id),
        images: product.imageUrl ? [product.imageUrl] : [],
    };
}

export function getSellerProfile(sellerId: string): SellerProfile | undefined {
    const resolvedId = resolveSellerId(sellerId);
    const seller = findSeller(resolvedId);
    const publicProfile = readSellerPublicProfile(resolvedId);

    // 목업 판매자·저장된 공개 프로필이 있으면 상점 표시.
    // 회원 UUID만 있고 프로필 파일이 없으면 빈 상점. 그 외 슬러그는 404.
    if (!seller && !publicProfile && !isMemberSellerId(resolvedId)) {
        return undefined;
    }

    const baseSeller = seller ?? createFallbackSeller(resolvedId);
    const products = PRODUCT_MOCK_LIST.filter(
        (product) => resolveProductOwnerId(product) === resolvedId,
    ).sort((left, right) => right.postedOrder - left.postedOrder);

    return {
        seller: applySellerPublicProfile({ ...baseSeller, id: resolvedId }),
        products,
        reviews: getSellerReviews(resolvedId),
    };
}
