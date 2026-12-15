import { Text } from "@/components/atoms/Text";

type ProductMetaProps = {
    category: string;
    country?: string;
};

export function ProductMeta({ category, country }: ProductMetaProps) {
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <Text variant="catalog" className="min-w-0 truncate">
                {category}
            </Text>
            {country ? (
                <span className="inline-flex max-w-full min-w-0 rounded-full bg-clay-lavender/80 px-2 py-0.5 text-[11px] font-semibold text-clay-navy whitespace-normal shadow-clay-sm">
                    {country}
                </span>
            ) : null}
        </div>
    );
}
