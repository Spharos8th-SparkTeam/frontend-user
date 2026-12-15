"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CategoryCatalog, type CategoryCatalogProps } from "@/components/organisms/CategoryCatalog";
import { CategoryFilter, type CategoryFilterProps } from "@/components/organisms/CategoryFilter";
import { CategoryIntro, type CategoryIntroProps } from "@/components/organisms/CategoryIntro";

type CategoryTemplateProps = {
    intro: CategoryIntroProps;
    filter: CategoryFilterProps;
    catalog: CategoryCatalogProps;
};

const FILTER_ID = "category-detail-filter";

type FilterVisibility = "open" | "closed" | null;

export function CategoryTemplate({ intro, filter, catalog }: CategoryTemplateProps) {
    const [visibility, setVisibility] = useState<FilterVisibility>(null);
    const desktopOpen = visibility !== "closed";
    const mobileOpen = visibility === "open";
    const sidebarClass =
        visibility === "closed"
            ? "hidden"
            : visibility === "open"
              ? "min-w-0 lg:sticky lg:top-24 lg:z-10 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto"
              : "hidden min-w-0 lg:sticky lg:top-24 lg:z-10 lg:block lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto";
    const layoutClass =
        visibility === "closed"
            ? "flex min-w-0 flex-col"
            : "flex min-w-0 flex-col gap-6 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-8";

    return (
        <div className="flex flex-col gap-8 pt-4 sm:pt-6">
            <CategoryIntro {...intro} />
            <div className="flex min-w-0 flex-col gap-4">
                <div className="flex items-center">
                    <Button
                        type="button"
                        variant="outline"
                        className="border-[#e4e4e0] bg-white text-[#141413] lg:hidden"
                        aria-expanded={mobileOpen}
                        aria-controls={FILTER_ID}
                        onClick={() => setVisibility(mobileOpen ? "closed" : "open")}
                    >
                        {mobileOpen ? "필터 숨기기" : "검색 필터"}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        className="hidden border-[#e4e4e0] bg-white text-[#141413] lg:inline-flex"
                        aria-expanded={desktopOpen}
                        aria-controls={FILTER_ID}
                        onClick={() => setVisibility(desktopOpen ? "closed" : "open")}
                    >
                        {desktopOpen ? "필터 숨기기" : "검색 필터"}
                    </Button>
                </div>
                <div className={layoutClass}>
                    <aside id={FILTER_ID} className={sidebarClass}>
                        <CategoryFilter {...filter} />
                    </aside>
                    <div className="min-w-0">
                        <CategoryCatalog {...catalog} />
                    </div>
                </div>
            </div>
        </div>
    );
}
