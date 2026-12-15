import { Suspense } from "react";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { SellerPage } from "@/components/pages/SellerPage";
import { getSellerProfile } from "@/features/product/api/GetProductDetail";

type SellerRouteProps = {
    params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: SellerRouteProps): Promise<Metadata> {
    await connection();
    const { id } = await params;

    try {
        const profile = await getSellerProfile(id);

        return {
            title: profile ? `${profile.seller.name} · ReSpark` : "판매자 · ReSpark",
        };
    } catch {
        return {
            title: "판매자 · ReSpark",
        };
    }
}

export default function Page({ params }: SellerRouteProps) {
    return (
        <Suspense fallback={<PageSkeleton label="판매자 정보를 불러오는 중" />}>
            <SellerRoute params={params} />
        </Suspense>
    );
}

async function SellerRoute({ params }: SellerRouteProps) {
    // cacheComponents prerender에서 Presigned URL의 Date.now() 충돌을 피한다.
    await connection();
    const { id } = await params;
    const profile = await getSellerProfile(id);

    if (!profile) {
        notFound();
    }

    // 판매자가 바뀌면 상점 목록·탭 상태를 처음부터 다시 연다.
    return <SellerPage key={profile.seller.id} profile={profile} />;
}
