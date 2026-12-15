import { PackageOpen } from "lucide-react";
import { Text } from "@/components/atoms/Text";
import type { ChipOption } from "@/components/molecules/FilterChipGroup";
import { Pagination } from "@/components/molecules/Pagination";
import { SortTabs } from "@/components/molecules/SortTabs";
import { ProductCard } from "@/components/organisms/ProductCard";
import type { ProductSectionItem } from "@/components/organisms/ProductSection";

export type CategoryCatalogProps = {
    label: string;
    countLabel: string;
    sort: string;
    sortOptions: ChipOption[];
    onSortChange: (value: string) => void;
    products: ProductSectionItem[];
    emptyLabel: string;
    onToggleWish: (productId: string) => void;
    page: number;
    pageCount: number;
    onPageChange: (page: number) => void;
    loading?: boolean;
};

export function CategoryCatalog({
    label,
    countLabel,
    sort,
    sortOptions,
    onSortChange,
    products,
    emptyLabel,
    onToggleWish,
    page,
    pageCount,
    onPageChange,
    loading = false,
}: CategoryCatalogProps) {
    return (
        <section aria-label={label} className="@container">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-clay-navy">{countLabel}</p>
                <SortTabs value={sort} options={sortOptions} onChange={onSortChange} />
            </div>
            {loading ? (
                <p className="mt-6 text-sm text-clay-muted">상품을 불러오는 중</p>
            ) : products.length === 0 ? (
                <div className="mt-6 flex flex-col items-center gap-3 py-10 text-center">
                    <div
                        className="flex h-16 w-16 items-center justify-center rounded-full bg-clay-butter text-clay-navy shadow-clay"
                        aria-hidden
                    >
                        <PackageOpen className="h-7 w-7" />
                    </div>
                    <Text variant="caption" className="text-sm tracking-normal text-clay-muted">
                        {emptyLabel}
                    </Text>
                </div>
            ) : (
                <ul className="mt-5 grid grid-cols-2 gap-3 @sm:grid-cols-3 @sm:gap-4 @2xl:grid-cols-4 @4xl:grid-cols-5">
                    {products.map((product) => (
                        <li key={product.id} className="min-w-0">
                            <ProductCard
                                href={product.href}
                                imageSrc={product.imageSrc}
                                imageAlt={product.imageAlt}
                                category={product.category}
                                country={product.country}
                                title={product.title}
                                price={product.price}
                                status={product.status}
                                statusLabel={product.statusLabel}
                                wished={product.wished}
                                wishCount={product.wishCount}
                                wishLabel={product.wishLabel}
                                onToggleWish={() => onToggleWish(product.id)}
                            />
                        </li>
                    ))}
                </ul>
            )}
            {pageCount > 1 ? (
                <div className="mt-8">
                    <Pagination page={page} pageCount={pageCount} onPageChange={onPageChange} />
                </div>
            ) : null}
        </section>
    );
}
