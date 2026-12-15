import { PackageOpen } from "lucide-react";
import { Text } from "@/components/atoms/Text";
import { ProductCard, type ProductCardProps } from "@/components/organisms/ProductCard";
import { SectionHeader } from "@/components/molecules/SectionHeader";

export type ProductSectionItem = Omit<ProductCardProps, "onToggleWish"> & {
    id: string;
};

type ProductSectionProps = {
    title: string;
    description?: string;
    href: string;
    actionLabel: string;
    emptyLabel: string;
    products: ProductSectionItem[];
    onToggleWish: (productId: string) => void;
};

export function ProductSection({
    title,
    href,
    actionLabel,
    emptyLabel,
    products,
    onToggleWish,
}: ProductSectionProps) {
    return (
        <section className="min-w-0">
            <SectionHeader title={title} href={href} actionLabel={actionLabel} />
            {products.length === 0 ? (
                <div className="mt-6 flex flex-col items-center gap-3 py-10 text-center">
                    <div
                        className="flex h-14 w-14 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                        aria-hidden
                    >
                        <PackageOpen className="h-7 w-7" />
                    </div>
                    <Text variant="caption" className="text-sm tracking-normal text-clay-muted">
                        {emptyLabel}
                    </Text>
                </div>
            ) : (
                <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-5">
                    {products.map((product, index) => (
                        <li key={`${product.id}-${index}`} className="min-w-0">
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
        </section>
    );
}
