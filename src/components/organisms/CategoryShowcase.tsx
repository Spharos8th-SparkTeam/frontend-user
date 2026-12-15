import Link from "@/components/atoms/AppLink";
import { Heading } from "@/components/atoms/Heading";

export type CategoryShowcaseItem = {
    href: string;
    label: string;
};

type CategoryShowcaseProps = {
    title: string;
    description?: string;
    categories: CategoryShowcaseItem[];
};

export function CategoryShowcase({ title, categories }: CategoryShowcaseProps) {
    if (categories.length === 0) {
        return null;
    }

    return (
        <section className="min-w-0">
            <Heading level="h2">{title}</Heading>
            <ul className="mt-4 grid grid-cols-2 border-t border-l border-border sm:grid-cols-3 lg:grid-cols-6">
                {categories.map((category) => (
                    <li key={category.href} className="min-w-0">
                        <Link
                            href={category.href}
                            className="flex h-14 items-center px-4 text-sm font-medium text-foreground border-r border-b border-border transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                        >
                            {category.label}
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
