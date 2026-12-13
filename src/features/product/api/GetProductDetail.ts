import { cache } from "react";
import {
    fetchProductDetailBody,
    fetchUserShopProductPage,
    isProductApiRecord,
    readProductNumber,
    readProductSaleStatus,
    resolveProductMediaUrl,
    type HomeProduct,
} from "@/features/product/api/GetProductApi";
import { resolveSellerProfileDisplayImageUrl } from "@/features/mypage/api/ResolveMemberProfileImageUrl";
import { fetchPublicSellerProfile } from "@/features/product/api/GetPublicSellerProfile";
import {
    applySellerPublicProfile,
    readSellerPublicProfile,
} from "@/features/product/api/SellerPublicProfileStore";
import reviewJson from "@/features/product/mocks/reviews.json";
import sellerJson from "@/features/product/mocks/sellers.json";
import type { Product } from "@/features/product/model/Product";
import {
    isMemberSellerId,
    resolveSellerId,
    type ProductReview,
    type Seller,
} from "@/features/product/model/Seller";

const SELLER_LIST = sellerJson as Seller[];
const REVIEW_LIST = reviewJson as ProductReview[];

const sellerById = new Map(SELLER_LIST.map((seller) => [seller.id, seller]));

export type ProductDetailMedia = {
    src: string;
    fileName: string;
    fileSize: number;
    fileType: "IMAGE" | "VIDEO";
};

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
    // 수정 화면에서 기존 S3 키를 TEMP로 재등록할 때 쓴다.
    medias: ProductDetailMedia[];
};

export type SellerShopList = {
    products: Product[];
    hasNext: boolean;
    nextCursor?: string;
};

export type SellerProfile = {
    seller: Seller;
    selling: SellerShopList;
    sold: SellerShopList;
    reviews: ProductReview[];
};

const EMPTY_SELLER_SHOP_LIST: SellerShopList = {
    products: [],
    hasNext: false,
};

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

function getSellerReviews(sellerId: string): ProductReview[] {
    const resolvedId = resolveSellerId(sellerId);

    return REVIEW_LIST.filter(
        (review) => resolveSellerId(review.sellerId) === resolvedId,
    );
}

function formatPostedLabel(createdAt: string | undefined): string {
    if (!createdAt) {
        return "";
    }

    const created = new Date(createdAt);

    if (Number.isNaN(created.getTime())) {
        return "";
    }

    const diffMs = Date.now() - created.getTime();
    const hours = Math.floor(diffMs / (1000 * 60 * 60));

    if (hours < 1) {
        return "방금 전";
    }

    if (hours < 24) {
        return `${hours}시간 전`;
    }

    const days = Math.floor(hours / 24);

    if (days === 1) {
        return "어제";
    }

    if (days < 30) {
        return `${days}일 전`;
    }

    return created.toLocaleDateString("ko-KR");
}

function isImageMediaFileName(fileName: string): boolean {
    return /\.(jpe?g|png|gif|webp|avif)$/i.test(fileName.trim());
}

function isImageMediaItem(item: Record<string, unknown>): boolean {
    const fileType =
        typeof item.fileType === "string" ? item.fileType.trim().toUpperCase() : "";

    if (fileType === "IMAGE") {
        return true;
    }

    if (fileType === "VIDEO") {
        return false;
    }

    // fileType이 없으면 확장자로 판별한다(구 응답 호환).
    const fileName = typeof item.fileName === "string" ? item.fileName.trim() : "";

    return fileName !== "" && isImageMediaFileName(fileName);
}

function readMediaImageUrl(item: Record<string, unknown>): string {
    // 상세 API는 MEDIA_BASE_URL+fileName인 mediaUrl을 우선 제공한다.
    const mediaUrl = typeof item.mediaUrl === "string" ? item.mediaUrl.trim() : "";

    if (mediaUrl !== "") {
        return resolveProductMediaUrl(mediaUrl);
    }

    const fileName = typeof item.fileName === "string" ? item.fileName.trim() : "";

    if (fileName === "") {
        return "";
    }

    return resolveProductMediaUrl(fileName);
}

function sortProductMedias(value: unknown): Record<string, unknown>[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return [...value]
        .filter((item): item is Record<string, unknown> => isProductApiRecord(item))
        .sort((left, right) => {
            const leftOrder = typeof left.sortOrder === "number" ? left.sortOrder : 0;
            const rightOrder = typeof right.sortOrder === "number" ? right.sortOrder : 0;

            return leftOrder - rightOrder;
        });
}

// 수정 TEMP 재등록에 fileType·fileSize·fileName이 필요하다.
// backend-product develop의 상세 미디어 DTO는 fileName·sortOrder만 있어 여기서 모두 걸러진다.
// 선행 배포: feature/45-productUpdateMediaConfirm 또는 feature/47-productMediaTempDelete 이상
// (상세 medias 메타 + PUT mediaUuids 교체). 구버전이면 갤러리 이미지만 보이고 수정 저장은 막힌다.
function readProductDetailMedias(value: unknown): ProductDetailMedia[] {
    const medias: ProductDetailMedia[] = [];

    for (const item of sortProductMedias(value)) {
        const fileTypeRaw =
            typeof item.fileType === "string" ? item.fileType.trim().toUpperCase() : "";
        const fileName = typeof item.fileName === "string" ? item.fileName.trim() : "";
        const fileSize =
            typeof item.fileSize === "number" ? item.fileSize : Number(item.fileSize);

        if (fileTypeRaw !== "IMAGE" && fileTypeRaw !== "VIDEO") {
            continue;
        }

        if (fileName === "" || !Number.isFinite(fileSize) || fileSize <= 0) {
            continue;
        }

        const src = readMediaImageUrl(item);

        if (!src) {
            continue;
        }

        medias.push({
            src,
            fileName,
            fileSize: Math.floor(fileSize),
            fileType: fileTypeRaw === "VIDEO" ? "VIDEO" : "IMAGE",
        });
    }

    return medias;
}

function readMediaImages(value: unknown): string[] {
    const images: string[] = [];

    for (const item of sortProductMedias(value)) {
        if (!isImageMediaItem(item)) {
            continue;
        }

        const url = readMediaImageUrl(item);

        if (url) {
            images.push(url);
        }
    }

    return images;
}

async function resolveDetailSeller(sellerUuid: string): Promise<Seller> {
    const resolvedId = resolveSellerId(sellerUuid);
    const seller = findSeller(resolvedId) ?? createFallbackSeller(resolvedId);
    const baseSeller = { ...seller, id: resolvedId };

    if (!isMemberSellerId(resolvedId)) {
        const withLocal = applySellerPublicProfile(baseSeller);

        return {
            ...withLocal,
            imageUrl: await resolveSellerProfileDisplayImageUrl(withLocal.imageUrl),
        };
    }

    const apiResult = await fetchPublicSellerProfile(resolvedId);

    if (!apiResult.ok) {
        // 404는 로컬 닉네임·사진을 노출하지 않는다. 연결 실패만 로컬 폴백한다.
        if (apiResult.reason === "not_found") {
            return {
                ...baseSeller,
                imageUrl: await resolveSellerProfileDisplayImageUrl(baseSeller.imageUrl),
            };
        }

        const withLocal = applySellerPublicProfile(baseSeller);

        return {
            ...withLocal,
            imageUrl: await resolveSellerProfileDisplayImageUrl(withLocal.imageUrl),
        };
    }

    const withApi: Seller = {
        ...baseSeller,
        name: apiResult.profile.nickname,
        imageUrl: apiResult.profile.imageUrl || baseSeller.imageUrl,
    };
    const imageUrl = await resolveSellerProfileDisplayImageUrl(
        withApi.imageUrl || applySellerPublicProfile(baseSeller).imageUrl,
    );

    return {
        ...withApi,
        imageUrl,
    };
}

function toShopProduct(card: HomeProduct, postedOrder: number): Product {
    return {
        id: card.id,
        title: card.title,
        imageUrl: card.imageUrl,
        category: card.category,
        country: "",
        price: card.price,
        condition: "",
        saleStatus: card.saleStatus,
        description: "",
        likes: card.likes,
        postedOrder,
    };
}

function toSellerShopList(
    cards: HomeProduct[],
    hasNext: boolean,
    nextCursor: string | undefined,
): SellerShopList {
    return {
        products: cards.map((card, index) => toShopProduct(card, cards.length - index)),
        hasNext,
        nextCursor,
    };
}

// 응답 형식 오류는 throw. 호출부는 404(undefined)와 구분한다.
async function toProductDetail(value: unknown): Promise<ProductDetail> {
    if (!isProductApiRecord(value)) {
        throw new Error("상품 상세 응답 형식이 다릅니다.");
    }

    const saleStatus = readProductSaleStatus(value.status);
    const price = readProductNumber(value.price);
    const likes = readProductNumber(value.wishCount) ?? 0;
    const viewCount = readProductNumber(value.viewCount) ?? 0;
    const productUuid =
        typeof value.productUuid === "string" && value.productUuid.trim() !== ""
            ? value.productUuid.trim()
            : undefined;
    const title =
        typeof value.title === "string" && value.title.trim() !== ""
            ? value.title.trim()
            : undefined;
    const sellerUuid =
        typeof value.sellerUuid === "string" && value.sellerUuid.trim() !== ""
            ? value.sellerUuid.trim()
            : undefined;

    if (!productUuid || !title || !saleStatus || price === undefined || !sellerUuid) {
        throw new Error("상품 상세 응답 형식이 다릅니다.");
    }

    const topCategoryName =
        typeof value.topCategoryName === "string" ? value.topCategoryName.trim() : "";
    const subCategoryName =
        typeof value.subCategoryName === "string" ? value.subCategoryName.trim() : "";
    const description = typeof value.description === "string" ? value.description : "";
    const createdAt = typeof value.createdAt === "string" ? value.createdAt : undefined;
    const medias = readProductDetailMedias(value.medias);
    const images = readMediaImages(value.medias);
    const seller = await resolveDetailSeller(sellerUuid);
    const product: Product = {
        id: productUuid,
        title,
        imageUrl: images[0] ?? "",
        category: topCategoryName || "기타",
        country: subCategoryName,
        price,
        condition: "",
        saleStatus,
        description,
        likes,
        postedOrder: createdAt ? new Date(createdAt).getTime() : 0,
    };

    return {
        product,
        seller,
        // 후기 API 연동 전. 목업 후기를 실 sellerUuid에 섞지 않는다.
        reviews: [],
        reviewCount: 0,
        // 상세 API에 배송비 필드가 없어 화면 기본값만 둔다.
        shippingFee: 0,
        location: subCategoryName
            ? `${subCategoryName} · 택배`
            : seller.city
              ? `${seller.city} · 택배`
              : "택배",
        postedLabel: formatPostedLabel(createdAt),
        viewCount,
        images,
        medias,
    };
}

// GET /api/v1/products/{productUuid}. 404·잘못된 ID만 undefined. 같은 요청 내 metadata·본문이 한 번만 호출한다.
export const getProductDetail = cache(
    async (productId: string): Promise<ProductDetail | undefined> => {
        const body = await fetchProductDetailBody(productId);

        if (body === undefined) {
            return undefined;
        }

        return await toProductDetail(body);
    },
);

export const getSellerProfile = cache(
    async (sellerId: string): Promise<SellerProfile | undefined> => {
        const resolvedId = resolveSellerId(sellerId);
        const seller = findSeller(resolvedId);
        const localPublicProfile = readSellerPublicProfile(resolvedId);
        const apiResult = isMemberSellerId(resolvedId)
            ? await fetchPublicSellerProfile(resolvedId)
            : undefined;
        const apiProfile = apiResult?.ok ? apiResult.profile : undefined;
        const apiNotFound = Boolean(
            isMemberSellerId(resolvedId) &&
                apiResult &&
                !apiResult.ok &&
                apiResult.reason === "not_found",
        );

        // 회원 UUID 404는 로컬 프로필이 있어도 상점을 열지 않는다.
        if (apiNotFound && !seller) {
            return undefined;
        }

        // ACTIVE 공개 프로필·목업이 있으면 상점 표시. API 실패 시에만 로컬 저장을 폴백한다.
        if (!seller && !apiProfile && (apiNotFound || !localPublicProfile)) {
            if (!isMemberSellerId(resolvedId) || apiNotFound) {
                return undefined;
            }
        }

        const baseSeller = seller ?? createFallbackSeller(resolvedId);
        const withApi: Seller = apiProfile
            ? {
                  ...baseSeller,
                  id: resolvedId,
                  name: apiProfile.nickname,
                  imageUrl: apiProfile.imageUrl || baseSeller.imageUrl,
              }
            : { ...baseSeller, id: resolvedId };
        const sellerProfile = apiProfile
            ? withApi.imageUrl
                ? withApi
                : {
                      ...withApi,
                      imageUrl: localPublicProfile?.imageUrl,
                  }
            : apiNotFound
              ? withApi
              : applySellerPublicProfile(withApi);
        const displayImageUrl = await resolveSellerProfileDisplayImageUrl(sellerProfile.imageUrl);
        // 회원 UUID 상점만 sell/sold API 첫 페이지를 채운다. 이후는 커서 더 보기로 이어 읽는다.
        const [sellingPage, soldPage] = isMemberSellerId(resolvedId)
            ? await Promise.all([
                  fetchUserShopProductPage(resolvedId, "sell"),
                  fetchUserShopProductPage(resolvedId, "sold"),
              ])
            : [undefined, undefined];

        return {
            seller: {
                ...sellerProfile,
                imageUrl: displayImageUrl,
            },
            selling: sellingPage
                ? toSellerShopList(
                      sellingPage.content,
                      sellingPage.hasNext,
                      sellingPage.nextCursor,
                  )
                : EMPTY_SELLER_SHOP_LIST,
            sold: soldPage
                ? toSellerShopList(soldPage.content, soldPage.hasNext, soldPage.nextCursor)
                : EMPTY_SELLER_SHOP_LIST,
            reviews: getSellerReviews(resolvedId),
        };
    },
);
