import Link from "next/link";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";

export type CategoryShowcaseItem = {
    href: string;
    label: string;
};

type CategoryShowcaseProps = {
    title: string;
    description?: string;
    categories: CategoryShowcaseItem[];
};

const TOY_STYLES = [
    {
        blob: "from-[#FFD6C2] to-[#FFB89A]",
        accent: "bg-[#FFE28A]",
        glyph: "🧸",
    },
    {
        blob: "from-[#FFE4E8] to-[#FFC2D0]",
        accent: "bg-[#DCCBFF]",
        glyph: "🎴",
    },
    {
        blob: "from-[#DCCBFF] to-[#C4B0FF]",
        accent: "bg-[#FFD6C2]",
        glyph: "🧱",
    },
    {
        blob: "from-[#FFE28A] to-[#FFD060]",
        accent: "bg-[#FFE4E8]",
        glyph: "🎨",
    },
    {
        blob: "from-[#E8F4FF] to-[#CDE6FF]",
        accent: "bg-[#DCCBFF]",
        glyph: "🪆",
    },
    {
        blob: "from-[#E6FFE8] to-[#C8F5CF]",
        accent: "bg-[#FFE28A]",
        glyph: "🫧",
    },
] as const;

export function CategoryShowcase({ title, description, categories }: CategoryShowcaseProps) {
    if (categories.length === 0) {
        return null;
    }

    return (
        <section>
            <div className="mb-6 max-w-xl">
                <Heading level="h2">{title}</Heading>
                {description ? (
                    <Text
                        variant="caption"
                        className="mt-2 text-sm tracking-normal text-clay-muted"
                    >
                        {description}
                    </Text>
                ) : null}
            </div>
            <ul className="scroll-clean flex gap-4 overflow-x-auto pb-2 sm:grid sm:grid-cols-3 sm:overflow-visible lg:grid-cols-6">
                {categories.map((category, index) => {
                    const style = TOY_STYLES[index % TOY_STYLES.length];

                    return (
                        <li key={category.href} className="w-36 shrink-0 sm:w-auto">
                            <Link
                                href={category.href}
                                className="group flex h-full flex-col items-center gap-3 rounded-clay bg-white p-4 shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-clay clay-motion focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay-purple focus-visible:ring-offset-2"
                            >
                                <div
                                    className={`relative flex h-20 w-20 items-center justify-center rounded-[28px] bg-gradient-to-br ${style.blob} shadow-clay`}
                                    aria-hidden
                                >
                                    <span
                                        className={`absolute -right-1 -top-1 h-6 w-6 rounded-full ${style.accent} shadow-clay-sm`}
                                    />
                                    <span className="text-3xl drop-shadow-sm">{style.glyph}</span>
                                </div>
                                <span className="text-center text-sm font-semibold text-clay-navy">
                                    {category.label}
                                </span>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
