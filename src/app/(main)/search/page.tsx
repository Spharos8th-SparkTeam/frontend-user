import { Suspense } from "react";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import type { Metadata } from "next";
import { SearchPage } from "@/components/pages/SearchPage";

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
        <Suspense fallback={<PageSkeleton label="검색 결과를 불러오는 중" />}>
            <SearchRoute searchParams={searchParams} />
        </Suspense>
    );
}

async function SearchRoute({ searchParams }: SearchRouteProps) {
    const { q } = await searchParams;
    const keyword = readKeyword(q);

    return <SearchPage key={keyword} keyword={keyword} />;
}
