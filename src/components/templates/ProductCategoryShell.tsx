import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { MainTemplate } from "@/components/templates/MainTemplate";
import { getTopProductCategories } from "@/features/product/api/GetProductApi";

type ProductCategoryShellProps = {
    children: ReactNode;
};

export function ProductCategoryShell({ children }: ProductCategoryShellProps) {
    return (
        <Suspense
            fallback={
                <MainTemplate categories={[]} categoryMessage="카테고리를 불러오는 중">
                    {children}
                </MainTemplate>
            }
        >
            <ConnectedCategoryShell>{children}</ConnectedCategoryShell>
        </Suspense>
    );
}

async function ConnectedCategoryShell({ children }: ProductCategoryShellProps) {
    // cacheComponents prerender에서 AbortSignal.timeout(Date.now) 충돌을 피한다.
    await connection();

    let categories: Awaited<ReturnType<typeof getTopProductCategories>> = [];
    let categoryMessage: string | undefined;

    try {
        categories = await getTopProductCategories();
    } catch (error) {
        categoryMessage =
            error instanceof Error ? error.message : "상품 카테고리를 불러오지 못했습니다.";
    }

    return (
        <MainTemplate categories={categories} categoryMessage={categoryMessage}>
            {children}
        </MainTemplate>
    );
}
