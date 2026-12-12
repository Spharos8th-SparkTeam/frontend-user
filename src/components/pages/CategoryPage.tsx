"use client";

import { useEffect, useState } from "react";
import type { SaleBadgeStatus } from "@/components/atoms/Badge";
import type { ProductSectionItem } from "@/components/organisms/ProductSection";
import { CategoryTemplate } from "@/components/templates/CategoryTemplate";
import { usePageLocale } from "@/components/templates/MainTemplate";
import {
    CATEGORY_FILTER_ALL,
    CATEGORY_SORT,
    type CategorySort,
} from "@/features/product/api/GetCategoryProductList";
import { getVisibleLikeCount } from "@/features/product/api/GetHomeProductList";
import type { HomeProduct } from "@/features/product/api/GetProductApi";
import { loadProductListPage } from "@/features/product/api/GetProductList";
import { toggleProductWish, useWishedIds } from "@/features/product/model/WishList";
import {
    CATEGORY_ALL_SLUG,
    SALE_STATUS,
    formatUsd,
    type SaleStatus,
} from "@/features/product/model/Product";
import { translate, translateCategoryLabel, type LocaleId } from "@/shared/config/Locale";

const COUNTRY_LIST = ["일본", "중국", "대만", "미국", "덴마크", "체코", "독일"] as const;

const STATUS_BADGE: Record<SaleStatus, SaleBadgeStatus> = {
    [SALE_STATUS.ON_SALE]: "onSale",
    [SALE_STATUS.RESERVED]: "reserved",
    [SALE_STATUS.SOLD]: "sold",
};

const SORT_OPTIONS = [
    { value: CATEGORY_SORT.NEW, label: "최신순" },
    { value: CATEGORY_SORT.LIKES, label: "인기순" },
    { value: CATEGORY_SORT.PRICE_ASC, label: "낮은 가격순" },
    { value: CATEGORY_SORT.PRICE_DESC, label: "높은 가격순" },
] as const;

type CategoryPageProps = {
    slug: string;
    label: string;
    categoryUuid?: string;
    categoryLoadError?: string;
    initialSort?: CategorySort;
};

function readPriceBound(value: string): number | undefined {
    if (value === "") {
        return undefined;
    }

    const amount = Number(value);

    if (!Number.isFinite(amount)) {
        return undefined;
    }

    return amount;
}

function toCatalogItem(
    product: HomeProduct,
    wishedIds: ReadonlySet<string>,
    locale: LocaleId,
): ProductSectionItem {
    const wished = wishedIds.has(product.id);
    const statusLabel =
        product.saleStatus === SALE_STATUS.RESERVED
            ? translate(locale, "statusReserved")
            : product.saleStatus === SALE_STATUS.SOLD
              ? translate(locale, "statusSold")
              : translate(locale, "statusOnSale");

    return {
        id: product.id,
        href: `/products/${product.id}`,
        imageSrc: product.imageUrl,
        imageAlt: product.title,
        category: product.category,
        country: "",
        title: product.title,
        price: formatUsd(product.price),
        status: STATUS_BADGE[product.saleStatus],
        statusLabel,
        wished,
        wishCount: getVisibleLikeCount(product, wished),
        wishLabel: wished ? translate(locale, "wishOff") : translate(locale, "wishOn"),
    };
}

export function CategoryPage({
    slug,
    label,
    categoryUuid,
    categoryLoadError,
    initialSort = CATEGORY_SORT.NEW,
}: CategoryPageProps) {
    const locale = usePageLocale();
    const [country, setCountry] = useState(CATEGORY_FILTER_ALL);
    const [status, setStatus] = useState(CATEGORY_FILTER_ALL);
    const [minPrice, setMinPrice] = useState("");
    const [maxPrice, setMaxPrice] = useState("");
    const [appliedMinPrice, setAppliedMinPrice] = useState("");
    const [appliedMaxPrice, setAppliedMaxPrice] = useState("");
    const [sort, setSort] = useState<CategorySort>(initialSort);
    const [page, setPage] = useState(1);
    const [products, setProducts] = useState<HomeProduct[]>([]);
    const [totalElements, setTotalElements] = useState(0);
    const [pageCount, setPageCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(categoryLoadError ?? "");
    const wishedIds = useWishedIds();

    useEffect(() => {
        let cancelled = false;

        async function loadProducts() {
            if (slug !== CATEGORY_ALL_SLUG && !categoryUuid) {
                setProducts([]);
                setTotalElements(0);
                setPageCount(0);
                setLoadError(categoryLoadError || "상품 카테고리를 찾을 수 없습니다.");
                setLoading(false);
                return;
            }

            setLoading(true);
            setLoadError("");

            try {
                const result = await loadProductListPage({
                    categoryUuid: slug === CATEGORY_ALL_SLUG ? undefined : categoryUuid,
                    page,
                    sort,
                    country,
                    status,
                    minPrice: readPriceBound(appliedMinPrice),
                    maxPrice: readPriceBound(appliedMaxPrice),
                });

                if (cancelled) {
                    return;
                }

                setProducts(result.content);
                setTotalElements(result.totalElements);
                setPageCount(result.totalPages);
            } catch (error) {
                if (cancelled) {
                    return;
                }

                setProducts([]);
                setTotalElements(0);
                setPageCount(0);
                setLoadError(
                    error instanceof Error ? error.message : "상품 목록을 불러오지 못했습니다.",
                );
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        void loadProducts();

        return () => {
            cancelled = true;
        };
    }, [
        appliedMaxPrice,
        appliedMinPrice,
        categoryLoadError,
        categoryUuid,
        country,
        page,
        slug,
        sort,
        status,
    ]);
    const currentPage = pageCount === 0 ? 1 : Math.min(page, pageCount);

    useEffect(() => {
        if (pageCount > 0 && page > pageCount) {
            setPage(pageCount);
        }
    }, [page, pageCount]);

    function changeCountry(nextCountry: string) {
        setCountry(nextCountry);
        setPage(1);
    }

    function changeStatus(nextStatus: string) {
        setStatus(nextStatus);
        setPage(1);
    }

    function applyPrice() {
        setAppliedMinPrice(minPrice);
        setAppliedMaxPrice(maxPrice);
        setPage(1);
    }

    function changeSort(nextSort: string) {
        setSort(nextSort as CategorySort);
        setPage(1);
    }

    function resetFilters() {
        setCountry(CATEGORY_FILTER_ALL);
        setStatus(CATEGORY_FILTER_ALL);
        setMinPrice("");
        setMaxPrice("");
        setAppliedMinPrice("");
        setAppliedMaxPrice("");
        setSort(CATEGORY_SORT.NEW);
        setPage(1);
    }

    function toggleWish(productId: string) {
        toggleProductWish(productId);
    }

    return (
        <CategoryTemplate
            intro={{
                title:
                    slug === CATEGORY_ALL_SLUG
                        ? translate(locale, "categoryAllProducts")
                        : translateCategoryLabel(locale, slug || label),
                description: "원하는 상품을 찾아보세요.",
            }}
            filter={{
                title: "상세 검색",
                resetLabel: "필터 초기화",
                onReset: resetFilters,
                countryLabel: "국가",
                country,
                countryOptions: [
                    { value: CATEGORY_FILTER_ALL, label: "전체" },
                    ...COUNTRY_LIST.map((item) => ({ value: item, label: item })),
                ],
                onCountryChange: changeCountry,
                statusLabel: "판매 상태",
                status,
                statusOptions: [
                    { value: CATEGORY_FILTER_ALL, label: "전체" },
                    { value: SALE_STATUS.ON_SALE, label: SALE_STATUS.ON_SALE },
                    { value: SALE_STATUS.RESERVED, label: SALE_STATUS.RESERVED },
                    { value: SALE_STATUS.SOLD, label: SALE_STATUS.SOLD },
                ],
                onStatusChange: changeStatus,
                priceLabel: "가격대",
                minPrice,
                maxPrice,
                priceActionLabel: "가격 적용",
                priceHint: "가격 입력 후 적용을 눌러주세요.",
                onMinPriceChange: setMinPrice,
                onMaxPriceChange: setMaxPrice,
                onApplyPrice: applyPrice,
            }}
            catalog={{
                label:
                    translateCategoryLabel(locale, slug || label) ||
                    translate(locale, "categoryAllProducts"),
                countLabel: loading
                    ? "상품을 불러오는 중"
                    : loadError
                      ? loadError
                      : `현재 ${totalElements}개 상품`,
                sort,
                sortOptions: [...SORT_OPTIONS],
                onSortChange: changeSort,
                products: products.map((product) => toCatalogItem(product, wishedIds, locale)),
                emptyLabel: loadError || translate(locale, "emptyProducts"),
                onToggleWish: toggleWish,
                page: currentPage,
                pageCount,
                onPageChange: setPage,
                loading,
            }}
        />
    );
}
