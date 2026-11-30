import { Suspense } from "react";
import type { Metadata } from "next";
import { SearchPage } from "@/components/pages/SearchPage";
import { getHomeCatalog } from "@/features/product/api/GetHomeProductList";

type SearchRouteProps = {
    searchParams: Promise<{ q?: string | string[] }>;
};

function readKeyword(value: string | string[] | undefined): string {
    const keyword = Array.isArray(value) ? value[0] : value;

    return keyword?.trim() ?? "";
}

export async function generateMetadata({ searchParams }: SearchRouteProps): Promise<Metadata> {
    const { q } = await searchParams;
    const keyword = readKeyword(q);
    const title = keyword ? `“${keyword}” 검색` : "검색";

    return { title: `${title} · ReSpark` };
}

export default function Page({ searchParams }: SearchRouteProps) {
    return (
        <Suspense>
            <SearchRoute searchParams={searchParams} />
        </Suspense>
    );
}

async function SearchRoute({ searchParams }: SearchRouteProps) {
    const { q } = await searchParams;
    const keyword = readKeyword(q);

    return <SearchPage key={keyword} keyword={keyword} products={getHomeCatalog()} />;
}
