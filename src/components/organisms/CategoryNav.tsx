import { NavLink } from "@/components/atoms/NavLink";

export type CategoryNavItem = {
    href: string;
    label: string;
    current?: boolean;
};

type CategoryNavProps = {
    label: string;
    categories: CategoryNavItem[];
};

const CHIP_TONES = [
    "bg-clay-peach text-clay-navy",
    "bg-clay-pink text-clay-navy",
    "bg-clay-lavender text-clay-navy",
    "bg-clay-butter text-clay-navy",
] as const;

export function CategoryNav({ label, categories }: CategoryNavProps) {
    return (
        <nav
            aria-label={label}
            className="scroll-clean flex items-center gap-3 overflow-x-auto pb-4 pt-2 sm:gap-3.5"
        >
            {categories.map((category, index) => {
                const tone = CHIP_TONES[index % CHIP_TONES.length];

                return (
                    <NavLink
                        key={category.href}
                        href={category.href}
                        current={category.current}
                        className={`min-w-0 max-w-[14rem] rounded-full px-4 py-2.5 text-sm font-semibold whitespace-normal transition-[box-shadow,transform] duration-150 clay-motion focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay-purple focus-visible:ring-offset-2 ${
                            category.current
                                ? "bg-clay-purple text-white shadow-clay-sm"
                                : `${tone} shadow-clay-sm hover:shadow-clay active:shadow-clay-pressed`
                        }`}
                    >
                        {category.label}
                    </NavLink>
                );
            })}
        </nav>
    );
}
