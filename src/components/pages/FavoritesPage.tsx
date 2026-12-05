"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SaleBadgeStatus } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Text } from "@/components/atoms/Text";
import { ProductCard } from "@/components/organisms/ProductCard";
import { FavoritesTemplate } from "@/components/templates/FavoritesTemplate";
import { usePageLocale } from "@/components/templates/MainTemplate";
import { loadFavoriteProducts } from "@/features/product/api/GetFavoriteProducts";
import { getVisibleLikeCount } from "@/features/product/api/GetHomeProductList";
import { PRODUCT_LIST_PAGE_SIZE, type HomeProduct } from "@/features/product/api/GetProductApi";
import { toggleProductWish, useWishedIds } from "@/features/product/model/WishList";
import { SALE_STATUS, formatUsd, type SaleStatus } from "@/features/product/model/Product";
import { translate } from "@/shared/config/Locale";

const STATUS_BADGE: Record<SaleStatus, SaleBadgeStatus> = {
    [SALE_STATUS.ON_SALE]: "onSale",
    [SALE_STATUS.RESERVED]: "reserved",
    [SALE_STATUS.SOLD]: "sold",
};

export function FavoritesPage() {
    const locale = usePageLocale();
    const wishedIds = useWishedIds();
    // 저장 순서는 오래된 것 먼저라, 목록은 최근 찜이 위로 오게 뒤집는다.
    const wishIdList = useMemo(() => [...wishedIds].reverse(), [wishedIds]);
    const [visibleCount, setVisibleCount] = useState(PRODUCT_LIST_PAGE_SIZE);
    const [products, setProducts] = useState<HomeProduct[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [loadError, setLoadError] = useState("");
    const hasProductsRef = useRef(false);
    const prevVisibleCountRef = useRef(PRODUCT_LIST_PAGE_SIZE);

    useEffect(() => {
        if (wishIdList.length === 0) {
            setVisibleCount(PRODUCT_LIST_PAGE_SIZE);
            return;
        }

        if (visibleCount > wishIdList.length) {
            setVisibleCount(wishIdList.length);
        }
    }, [wishIdList.length, visibleCount]);

    useEffect(() => {
        let cancelled = false;

        async function loadFavorites() {
            if (wishIdList.length === 0) {
                setProducts([]);
                setLoadError("");
                setLoading(false);
                setLoadingMore(false);
                hasProductsRef.current = false;
                prevVisibleCountRef.current = PRODUCT_LIST_PAGE_SIZE;
                return;
            }

            const isLoadMore = visibleCount > prevVisibleCountRef.current && hasProductsRef.current;

            if (isLoadMore) {
                setLoadingMore(true);
            } else {
                setLoading(true);
            }

            setLoadError("");

            try {
                const idsToLoad = wishIdList.slice(0, visibleCount);
                const nextProducts = await loadFavoriteProducts(idsToLoad);

                if (cancelled) {
                    return;
                }

                setProducts(nextProducts);
                hasProductsRef.current = nextProducts.length > 0;
                prevVisibleCountRef.current = visibleCount;
            } catch (error) {
                if (cancelled) {
                    return;
                }

                setProducts([]);
                hasProductsRef.current = false;
                setLoadError(
                    error instanceof Error
                        ? error.message
                        : "찜한 상품을 불러오지 못했습니다.",
                );
            } finally {
                if (!cancelled) {
                    setLoading(false);
                    setLoadingMore(false);
                }
            }
        }

        void loadFavorites();

        return () => {
            cancelled = true;
        };
    }, [wishIdList, visibleCount]);

    const hasMore = visibleCount < wishIdList.length;
    const countLabel =
        wishIdList.length === 0
            ? "찜한 상품이 없어요."
            : `${wishIdList.length}개 · ${PRODUCT_LIST_PAGE_SIZE}개씩 더 보기`;

    return (
        <FavoritesTemplate description="관심 매물을 모아 보고, 하트로 찜을 해제할 수 있어요. 가격이 내려가면 알림함으로 알려 드려요.">
            <p className="text-sm text-clay-navy">{countLabel}</p>
            {loadError ? <p className="text-sm text-[#8454E8]">{loadError}</p> : null}
            {loading && products.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center text-sm text-[#6B678A]">
                    찜한 상품을 불러오는 중이에요.
                </p>
            ) : null}
            {!loading && !loadError && wishIdList.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center">
                    <Text variant="caption" className="text-sm tracking-normal text-clay-muted">
                        아직 찜한 상품이 없어요.
                    </Text>
                </div>
            ) : null}
            {products.length > 0 ? (
                <>
                    <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
                        {products.map((product) => {
                            const wished = wishedIds.has(product.id);
                            const statusLabel =
                                product.saleStatus === SALE_STATUS.RESERVED
                                    ? translate(locale, "statusReserved")
                                    : product.saleStatus === SALE_STATUS.SOLD
                                      ? translate(locale, "statusSold")
                                      : translate(locale, "statusOnSale");

                            return (
                                <li key={product.id}>
                                    <ProductCard
                                        href={`/products/${product.id}`}
                                        imageSrc={product.imageUrl}
                                        imageAlt={product.title}
                                        category={product.category}
                                        country=""
                                        title={product.title}
                                        price={formatUsd(product.price)}
                                        status={STATUS_BADGE[product.saleStatus]}
                                        statusLabel={statusLabel}
                                        wished={wished}
                                        wishCount={getVisibleLikeCount(product, wished)}
                                        wishLabel={
                                            wished
                                                ? translate(locale, "wishOff")
                                                : translate(locale, "wishOn")
                                        }
                                        onToggleWish={() => toggleProductWish(product.id)}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                    {hasMore ? (
                        <div className="flex justify-center">
                            <Button
                                variant="secondary"
                                disabled={loadingMore || loading}
                                onClick={() => {
                                    setVisibleCount((prev) => prev + PRODUCT_LIST_PAGE_SIZE);
                                }}
                            >
                                {loadingMore || loading ? "불러오는 중" : "더 보기"}
                            </Button>
                        </div>
                    ) : null}
                </>
            ) : null}
            {!loading && !loadError && wishIdList.length > 0 && products.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center text-sm text-[#6B678A]">
                    찜한 상품 정보를 찾지 못했어요.
                </p>
            ) : null}
        </FavoritesTemplate>
    );
}
