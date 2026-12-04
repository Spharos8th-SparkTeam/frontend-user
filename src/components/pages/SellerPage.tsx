"use client";

import { useState } from "react";
import { Avatar } from "@/components/atoms/Avatar";
import { Button } from "@/components/atoms/Button";
import { type SaleBadgeStatus } from "@/components/atoms/Badge";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";
import { ProductCard } from "@/components/organisms/ProductCard";
import type {
    SellerProfile,
    SellerShopList,
} from "@/features/product/api/GetProductDetail";
import { getVisibleLikeCount } from "@/features/product/api/GetHomeProductList";
import {
    USER_SHOP_PAGE_SIZE,
    type HomeProduct,
    type UserShopKind,
    type UserShopRequestErrorReason,
} from "@/features/product/api/GetProductApi";
import { loadSellerShopProductPage } from "@/features/product/api/GetSellerShopProducts";
import { toggleProductWish, useWishedIds } from "@/features/product/model/WishList";
import {
    SALE_STATUS,
    formatUsd,
    type Product,
    type SaleStatus,
} from "@/features/product/model/Product";
import { isMemberSeller, type ProductReview } from "@/features/product/model/Seller";
import { useSellerPublicProfile } from "@/features/product/model/SellerPublicProfile";
import { useMemberSession } from "@/features/auth/model/MemberSession";

const STATUS_BADGE: Record<SaleStatus, SaleBadgeStatus> = {
    [SALE_STATUS.ON_SALE]: "onSale",
    [SALE_STATUS.RESERVED]: "reserved",
    [SALE_STATUS.SOLD]: "sold",
};

const STATUS_LABEL: Record<SaleStatus, string> = {
    [SALE_STATUS.ON_SALE]: "판매중",
    [SALE_STATUS.RESERVED]: "예약중",
    [SALE_STATUS.SOLD]: "판매완료",
};

const SELLER_TAB = {
    LISTINGS: "listings",
    SOLD: "sold",
    REVIEWS: "reviews",
} as const;

type SellerTab = (typeof SELLER_TAB)[keyof typeof SELLER_TAB];

const TAB_LIST = [
    { value: SELLER_TAB.LISTINGS, label: "판매중인 상품" },
    { value: SELLER_TAB.SOLD, label: "판매 완료된 상품" },
    { value: SELLER_TAB.REVIEWS, label: "리뷰" },
] as const;

type SellerPageProps = {
    profile: SellerProfile;
};

function formatCount(value: number): string {
    return new Intl.NumberFormat("ko-KR").format(value);
}

function averageRating(reviews: ProductReview[]): string {
    if (reviews.length === 0) {
        return "0.0";
    }

    const total = reviews.reduce((sum, review) => sum + review.rating, 0);

    return (total / reviews.length).toFixed(1);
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

function appendShopList(
    current: SellerShopList,
    cards: HomeProduct[],
    hasNext: boolean,
    nextCursor: string | undefined,
): SellerShopList {
    const seen = new Set(current.products.map((product) => product.id));
    const nextProducts = [...current.products];

    for (const card of cards) {
        if (seen.has(card.id)) {
            continue;
        }

        seen.add(card.id);
        nextProducts.push(toShopProduct(card, nextProducts.length + 1));
    }

    return {
        products: nextProducts,
        hasNext,
        nextCursor,
    };
}

function toShopListFromCards(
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

type ShopKindUiState = {
    loading: boolean;
    error: string;
    reason: UserShopRequestErrorReason | null;
};

type ShopKindState = Record<UserShopKind, ShopKindUiState>;

const EMPTY_SHOP_KIND_STATE: ShopKindState = {
    sell: { loading: false, error: "", reason: null },
    sold: { loading: false, error: "", reason: null },
};

export function SellerPage({ profile }: SellerPageProps) {
    const [tab, setTab] = useState<SellerTab>(SELLER_TAB.LISTINGS);
    const [selling, setSelling] = useState(profile.selling);
    const [sold, setSold] = useState(profile.sold);
    const [kindState, setKindState] = useState<ShopKindState>(EMPTY_SHOP_KIND_STATE);
    const wishedIds = useWishedIds();
    const { member } = useMemberSession();
    const liveSellerProfile = useSellerPublicProfile(profile.seller.id);
    const { seller, reviews } = profile;
    // 서버 seller.imageUrl을 쓰고, 내 상점이면 로그인 닉네임을 우선한다.
    const shopName =
        (isMemberSeller(seller.id, member?.memberId) && member?.name) ||
        liveSellerProfile?.name ||
        seller.name;
    const shopImageUrl = liveSellerProfile?.imageUrl || seller.imageUrl;
    const activeKind: UserShopKind = tab === SELLER_TAB.SOLD ? "sold" : "sell";
    const activeList = activeKind === "sold" ? sold : selling;
    const activeKindState = kindState[activeKind];

    function toggleWish(productId: string) {
        toggleProductWish(productId);
    }

    function setShopList(kind: UserShopKind, nextList: SellerShopList) {
        if (kind === "sold") {
            setSold(nextList);
            return;
        }

        setSelling(nextList);
    }

    function patchKindState(kind: UserShopKind, patch: Partial<ShopKindUiState>) {
        setKindState((prev) => ({
            ...prev,
            [kind]: {
                ...prev[kind],
                ...patch,
            },
        }));
    }

    async function loadMore(kind: UserShopKind) {
        const currentList = kind === "sold" ? sold : selling;

        if (kindState[kind].loading || !currentList.hasNext || !currentList.nextCursor) {
            return;
        }

        patchKindState(kind, { loading: true, error: "", reason: null });

        try {
            const result = await loadSellerShopProductPage({
                userUuid: seller.id,
                kind,
                cursor: currentList.nextCursor,
            });

            if (!result.ok) {
                patchKindState(kind, {
                    error: result.message,
                    reason: result.reason,
                });
                return;
            }

            setShopList(
                kind,
                appendShopList(
                    currentList,
                    result.page.content,
                    result.page.hasNext,
                    result.page.nextCursor,
                ),
            );
        } catch (error) {
            patchKindState(kind, {
                error:
                    error instanceof Error
                        ? error.message
                        : "상점 상품을 더 불러오지 못했어요.",
                reason: "request_failed",
            });
        } finally {
            patchKindState(kind, { loading: false });
        }
    }

    // 유효하지 않은 커서면 해당 탭 목록만 첫 페이지부터 다시 읽는다.
    async function reloadFromStart(kind: UserShopKind) {
        patchKindState(kind, { loading: true, error: "", reason: null });

        try {
            const result = await loadSellerShopProductPage({
                userUuid: seller.id,
                kind,
            });

            if (!result.ok) {
                patchKindState(kind, {
                    error: result.message,
                    reason: result.reason,
                });
                return;
            }

            setShopList(
                kind,
                toShopListFromCards(
                    result.page.content,
                    result.page.hasNext,
                    result.page.nextCursor,
                ),
            );
        } catch (error) {
            patchKindState(kind, {
                error:
                    error instanceof Error
                        ? error.message
                        : "상점 상품을 다시 불러오지 못했어요.",
                reason: "request_failed",
            });
        } finally {
            patchKindState(kind, { loading: false });
        }
    }

    return (
        <section className="mt-10 flex flex-col gap-8">
            <header className="flex flex-col gap-2 border border-clay-line rounded-2xl bg-white p-4">
                <div className="flex items-center gap-4">
                    <Avatar initial={shopName} size="lg" imageUrl={shopImageUrl} />
                    <div>
                        <Heading level="h2">{shopName}</Heading>
                        <p className="mt-2 text-sm text-[#6B678A]">
                            {seller.handle} · {seller.city}
                        </p>
                        <p className="mt-3 text-sm text-[#6B678A]">
                            평균 평점 {averageRating(reviews)} · 거래 {formatCount(seller.sales)} ·
                            후기 {formatCount(reviews.length)}
                        </p>
                    </div>
                </div>
                <p className="mt-4 max-w-2xl text-sm leading-7 text-[#6B678A]">{seller.bio}</p>
            </header>
            <div role="tablist" aria-label="판매자 상품" className="flex flex-wrap gap-4">
                {TAB_LIST.map((item) => {
                    const selected = item.value === tab;

                    return (
                        <button
                            key={item.value}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => {
                                setTab(item.value);
                            }}
                            className={
                                selected
                                    ? "text-sm font-semibold text-[#8454E8]"
                                    : "text-sm text-[#6B678A]"
                            }
                        >
                            {item.label}
                        </button>
                    );
                })}
            </div>
            {tab === SELLER_TAB.REVIEWS ? (
                <ReviewList reviews={reviews} />
            ) : (
                <div className="flex flex-col gap-4">
                    <ProductGrid
                        products={activeList.products}
                        wishedIds={wishedIds}
                        onToggleWish={toggleWish}
                    />
                    {activeKindState.error ? (
                        <div className="flex flex-col items-center gap-2">
                            <p className="text-sm text-[#8454E8]">{activeKindState.error}</p>
                            {activeKindState.reason === "invalid_cursor" ? (
                                <Button
                                    variant="secondary"
                                    disabled={activeKindState.loading}
                                    onClick={() => {
                                        void reloadFromStart(activeKind);
                                    }}
                                >
                                    {activeKindState.loading
                                        ? "불러오는 중"
                                        : "처음부터 다시 불러오기"}
                                </Button>
                            ) : null}
                        </div>
                    ) : null}
                    {activeList.products.length > 0 ? (
                        <p className="text-center text-xs text-[#6B678A]">
                            {activeList.products.length}개 · {USER_SHOP_PAGE_SIZE}개씩 더 보기
                        </p>
                    ) : null}
                    {activeList.hasNext ? (
                        <div className="flex justify-center">
                            <Button
                                variant="secondary"
                                disabled={activeKindState.loading}
                                onClick={() => {
                                    void loadMore(activeKind);
                                }}
                            >
                                {activeKindState.loading ? "불러오는 중" : "더 보기"}
                            </Button>
                        </div>
                    ) : null}
                </div>
            )}
        </section>
    );
}

function ProductGrid({
    products,
    wishedIds,
    onToggleWish,
}: {
    products: Product[];
    wishedIds: ReadonlySet<string>;
    onToggleWish: (productId: string) => void;
}) {
    if (products.length === 0) {
        return (
            <Text variant="caption" className="text-sm tracking-normal text-[#6B678A]">
                보여줄 상품이 없어요.
            </Text>
        );
    }

    return (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
            {products.map((product) => {
                const wished = wishedIds.has(product.id);

                return (
                    <li key={product.id}>
                        <ProductCard
                            href={`/products/${product.id}`}
                            imageSrc={product.imageUrl}
                            imageAlt={product.title}
                            category={product.category}
                            country={product.country}
                            title={product.title}
                            price={formatUsd(product.price)}
                            status={STATUS_BADGE[product.saleStatus]}
                            statusLabel={STATUS_LABEL[product.saleStatus]}
                            wished={wished}
                            wishCount={getVisibleLikeCount(product, wished)}
                            wishLabel={wished ? "찜 해제" : "찜하기"}
                            onToggleWish={() => onToggleWish(product.id)}
                        />
                    </li>
                );
            })}
        </ul>
    );
}

function ReviewList({ reviews }: { reviews: ProductReview[] }) {
    if (reviews.length === 0) {
        return (
            <Text variant="caption" className="text-sm tracking-normal text-[#6B678A]">
                아직 후기가 없어요.
            </Text>
        );
    }

    return (
        <ul className="flex flex-col gap-3">
            {reviews.map((review) => (
                <li key={review.id} className="rounded-2xl border border-clay-line bg-white/90 shadow-clay-sm p-4">
                    <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium text-[#29264B]">{review.author}</p>
                        <p className="text-sm text-[#8454E8]">평점 {review.rating.toFixed(1)}</p>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-[#6B678A]">{review.text}</p>
                    <p className="mt-2 text-xs text-[#6B678A]">{review.createdAt}</p>
                </li>
            ))}
        </ul>
    );
}
