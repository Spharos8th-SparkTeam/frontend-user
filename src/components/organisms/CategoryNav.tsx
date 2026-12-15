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

export function CategoryNav({ label, categories }: CategoryNavProps) {
    return (
        <div>
            <p className="mb-2 text-sm text-muted-foreground">{label}</p>
            <nav aria-label={label} className="flex min-w-0 flex-wrap gap-2">
                {categories.map((category) => (
                    <NavLink
                        key={category.href}
                        href={category.href}
                        current={category.current}
                        className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg border px-3 text-sm font-medium shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a1a1a] ${
                            category.current
                                ? "border-[#1a1a1a] bg-[#1a1a1a] text-white"
                                : "border-[#e4e4e0] bg-white text-[#1a1a1a] hover:bg-[#f4f4f2]"
                        }`}
                    >
                        {category.label}
                    </NavLink>
                ))}
            </nav>
        </div>
    );
}
