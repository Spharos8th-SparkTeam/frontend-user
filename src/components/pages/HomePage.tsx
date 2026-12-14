"use client";

import { CategoryShowcase } from "@/components/organisms/CategoryShowcase";
import { HeroSection } from "@/components/organisms/HeroSection";
import { ProductSection, type ProductSectionItem } from "@/components/organisms/ProductSection";
import { usePageLocale } from "@/components/templates/MainTemplate";
import { getVisibleLikeCount } from "@/features/product/api/GetHomeProductList";
import type { HomeProduct } from "@/features/product/api/GetProductApi";
import {
    CATEGORY_ALL_SLUG,
    CATEGORY_LIST,
    SALE_STATUS,
    formatUsd,
    type SaleStatus,
} from "@/features/product/model/Product";
import { CATEGORY_SORT } from "@/features/product/api/GetCategoryProductList";
import { toggleProductWish, useWishedIds } from "@/features/product/model/WishList";
import { translate, translateCategoryLabel, type LocaleId } from "@/shared/config/Locale";
import type { SaleBadgeStatus } from "@/components/atoms/Badge";

type HomePageProps = {
    popularProducts: HomeProduct[];
    newProducts: HomeProduct[];
    loadError?: string;
};

const STATUS_BADGE: Record<SaleStatus, SaleBadgeStatus> = {
    [SALE_STATUS.ON_SALE]: "onSale",
    [SALE_STATUS.RESERVED]: "reserved",
    [SALE_STATUS.SOLD]: "sold",
};

export function HomePage({ popularProducts, newProducts, loadError }: HomePageProps) {
    const locale = usePageLocale();
    const wishedIds = useWishedIds();
    const popularItems = popularProducts.map((product) =>
        toSectionItem(product, wishedIds, locale),
    );
    const newItems = newProducts.map((product) => toSectionItem(product, wishedIds, locale));

    return (
        <>
            {loadError ? <p className="text-sm text-clay-purple">{loadError}</p> : null}
            <HeroSection
                eyebrow={translate(locale, "heroEyebrow")}
                title={translate(locale, "heroTitle")}
                description={translate(locale, "heroBody")}
                primaryAction={{ href: "/sell", label: translate(locale, "sell") }}
                secondaryAction={{ href: "/orders", label: translate(locale, "orders") }}
            />
            <CategoryShowcase
                title={translate(locale, "categoryNav")}
                description={translate(locale, "footerTagline")}
                categories={CATEGORY_LIST.map((category) => ({
                    href: `/c/${category.slug}`,
                    label: translateCategoryLabel(locale, category.slug),
                }))}
            />
            <ProductSection
                title={translate(locale, "popularTitle")}
                description={translate(locale, "popularLede")}
                href={`/c/${CATEGORY_ALL_SLUG}?sort=${CATEGORY_SORT.LIKES}`}
                actionLabel={translate(locale, "viewAll")}
                emptyLabel={translate(locale, "emptyProducts")}
                products={popularItems}
                onToggleWish={toggleProductWish}
            />
            <ProductSection
                title={translate(locale, "newTitle")}
                description={translate(locale, "newLede")}
                href={`/c/${CATEGORY_ALL_SLUG}?sort=${CATEGORY_SORT.NEW}`}
                actionLabel={translate(locale, "viewAll")}
                emptyLabel={translate(locale, "emptyProducts")}
                products={newItems}
                onToggleWish={toggleProductWish}
            />
        </>
    );
}

function toSectionItem(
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
