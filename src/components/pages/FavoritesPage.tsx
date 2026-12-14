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
import {
    toggleProductWish,
    useWishMemberScope,
    useWishedIds,
} from "@/features/product/model/WishList";
import { SALE_STATUS, formatUsd, type SaleStatus } from "@/features/product/model/Product";
import { translate } from "@/shared/config/Locale";

const STATUS_BADGE: Record<SaleStatus, SaleBadgeStatus> = {
    [SALE_STATUS.ON_SALE]: "onSale",
    [SALE_STATUS.RESERVED]: "reserved",
    [SALE_STATUS.SOLD]: "sold",
};

export function FavoritesPage() {
    const locale = usePageLocale();
    const wishMemberScope = useWishMemberScope();
    const wishedIds = useWishedIds();
    // 저장 순서는 오래된 것 먼저라, 목록은 최근 찜이 위로 오게 뒤집는다.
    const wishIdList = useMemo(() => [...wishedIds].reverse(), [wishedIds]);
    const [visibleCount, setVisibleCount] = useState(PRODUCT_LIST_PAGE_SIZE);
    const [products, setProducts] = useState<HomeProduct[]>([]);
    const [failedIds, setFailedIds] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [retryToken, setRetryToken] = useState(0);
    const productCacheRef = useRef<Map<string, HomeProduct>>(new Map());
    const prevVisibleCountRef = useRef(PRODUCT_LIST_PAGE_SIZE);
    const hasCachedProductsRef = useRef(false);

    useEffect(() => {
        // 회원이 바뀌면 다른 회원 상세 캐시를 쓰지 않는다.
        productCacheRef.current = new Map();
        hasCachedProductsRef.current = false;
        setProducts([]);
        setFailedIds([]);
        setLoadError("");
        setVisibleCount(PRODUCT_LIST_PAGE_SIZE);
        prevVisibleCountRef.current = PRODUCT_LIST_PAGE_SIZE;
        setRetryToken((prev) => prev + 1);
    }, [wishMemberScope]);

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
        // 찜 해제 시 이미 받은 카드는 현재 찜 ID만 남긴다.
        const visibleIds = new Set(wishIdList.slice(0, visibleCount));

        setProducts((prev) => {
            const next = prev.filter(
                (product) => wishedIds.has(product.id) && visibleIds.has(product.id),
            );
            hasCachedProductsRef.current = next.length > 0;
            return next;
        });
        setFailedIds((prev) => prev.filter((productId) => wishedIds.has(productId)));
    }, [wishIdList, visibleCount, wishedIds]);

    useEffect(() => {
        let cancelled = false;

        async function loadFavorites() {
            if (wishIdList.length === 0) {
                setProducts([]);
                setFailedIds([]);
                setLoadError("");
                setLoading(false);
                setLoadingMore(false);
                hasCachedProductsRef.current = false;
                prevVisibleCountRef.current = PRODUCT_LIST_PAGE_SIZE;
                return;
            }

            const targetIds = wishIdList.slice(0, visibleCount);
            const missingIds = targetIds.filter((productId) => !productCacheRef.current.has(productId));

            function applyVisibleProducts() {
                const next = targetIds
                    .map((productId) => productCacheRef.current.get(productId))
                    .filter((product): product is HomeProduct => Boolean(product));

                hasCachedProductsRef.current = next.length > 0;
                setProducts(next);
            }

            // 캐시만으로 충분하면 네트워크 없이 화면만 맞춘다.
            if (missingIds.length === 0) {
                applyVisibleProducts();
                setFailedIds((prev) => prev.filter((productId) => targetIds.includes(productId)));
                setLoading(false);
                setLoadingMore(false);
                prevVisibleCountRef.current = visibleCount;
                return;
            }

            const isLoadMore = visibleCount > prevVisibleCountRef.current;

            if (isLoadMore) {
                setLoadingMore(true);
            } else if (!hasCachedProductsRef.current) {
                setLoading(true);
            }

            setLoadError("");

            try {
                const result = await loadFavoriteProducts(missingIds);

                if (cancelled) {
                    return;
                }

                for (const product of result.products) {
                    productCacheRef.current.set(product.id, product);
                }

                setFailedIds((prev) => {
                    const next = new Set(
                        prev.filter(
                            (productId) => !result.products.some((item) => item.id === productId),
                        ),
                    );

                    for (const productId of result.failedIds) {
                        next.add(productId);
                    }

                    return [...next].filter((productId) => targetIds.includes(productId));
                });

                applyVisibleProducts();
                prevVisibleCountRef.current = visibleCount;
            } catch (error) {
                if (cancelled) {
                    return;
                }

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
    }, [wishIdList, visibleCount, retryToken]);

    const hasMore = visibleCount < wishIdList.length;
    const visibleFailedIds = failedIds.filter((productId) =>
        wishIdList.slice(0, visibleCount).includes(productId),
    );
    const countLabel =
        wishIdList.length === 0
            ? "찜한 상품이 없어요."
            : `${wishIdList.length}개 · ${PRODUCT_LIST_PAGE_SIZE}개씩 더 보기`;

    return (
        <FavoritesTemplate description="관심 매물을 모아 보고, 하트로 찜을 해제할 수 있어요. 가격이 내려가면 알림함으로 알려 드려요.">
            <p className="text-sm text-clay-navy">{countLabel}</p>
            {loadError ? <p className="text-sm text-[#8454E8]">{loadError}</p> : null}
            {visibleFailedIds.length > 0 ? (
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-clay-line bg-white px-4 py-3">
                    <p className="text-sm text-clay-purple">
                        {visibleFailedIds.length}개 상품을 불러오지 못했어요.
                    </p>
                    <Button
                        variant="secondary"
                        disabled={loading || loadingMore}
                        onClick={() => {
                            for (const productId of visibleFailedIds) {
                                productCacheRef.current.delete(productId);
                            }
                            setFailedIds((prev) =>
                                prev.filter((productId) => !visibleFailedIds.includes(productId)),
                            );
                            setRetryToken((prev) => prev + 1);
                        }}
                    >
                        다시 시도
                    </Button>
                </div>
            ) : null}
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
            ) : null}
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
            {!loading &&
            !loadingMore &&
            !loadError &&
            !hasMore &&
            wishIdList.length > 0 &&
            products.length === 0 &&
            visibleFailedIds.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center text-sm text-[#6B678A]">
                    찜한 상품 정보를 찾지 못했어요.
                </p>
            ) : null}
        </FavoritesTemplate>
    );
}
