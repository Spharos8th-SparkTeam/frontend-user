import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { Logo } from "@/components/atoms/Logo";
import { MainTemplate } from "@/components/templates/MainTemplate";
import { getTopProductCategories } from "@/features/product/api/GetProductApi";

type ProductCategoryShellProps = {
    children: ReactNode;
};

export function ProductCategoryShell({ children }: ProductCategoryShellProps) {
    return (
        <Suspense
            fallback={
                // fallback에 MainTemplate을 두면 usePathname이 동적 라우트 prerender를 막는다.
                // 카테고리 조회 전에도 ReSpark 로고는 바로 보여 준다.
                <div className="flex min-h-full flex-col text-clay-navy">
                    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-4 sm:pt-4">
                        <div className="clay-panel mx-auto max-w-7xl rounded-[28px] px-4 sm:px-6">
                            <div className="flex min-h-16 items-center py-2">
                                <Logo />
                            </div>
                            <p className="pb-3 text-sm text-[#6B678A]">카테고리를 불러오는 중</p>
                        </div>
                    </header>
                    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
                        {children}
                    </main>
                </div>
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
