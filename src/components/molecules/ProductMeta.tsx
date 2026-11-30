import { Text } from "@/components/atoms/Text";

type ProductMetaProps = {
    category: string;
    country?: string;
};

export function ProductMeta({ category, country }: ProductMetaProps) {
    const label = country ? `${category} · ${country}` : category;

    return <Text variant="catalog">{label}</Text>;
}
