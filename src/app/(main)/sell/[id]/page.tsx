import { Suspense } from "react";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ProductEditPage } from "@/components/pages/ProductEditPage";
import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { issueProductMediaReuseGrant } from "@/features/media/api/ProductMediaReuseGrant";
import { getProductDetail } from "@/features/product/api/GetProductDetail";
import { isMemberSeller } from "@/features/product/model/Seller";

type ProductEditRouteProps = {
    params: Promise<{ id: string }>;
};

export const metadata: Metadata = {
    title: "상품 수정 · ReSpark",
};

export default function Page({ params }: ProductEditRouteProps) {
    return (
        <Suspense fallback={<PageSkeleton label="상품 정보를 불러오는 중" />}>
            <ProductEditRoute params={params} />
        </Suspense>
    );
}

async function ProductEditRoute({ params }: ProductEditRouteProps) {
    // cacheComponents prerender에서 formatPostedLabel의 Date.now() 충돌을 피한다.
    await connection();

    const { id } = await params;
    const detail = await getProductDetail(id);

    if (!detail) {
        notFound();
    }

    // 저장 시 상세 GET(조회수+) 없이 소유·미디어 키를 검증할 서명 grant.
    // 페이지 로드에서 이미 조회한 medias만 담는다.
    let mediaReuseGrant: string | undefined;
    const memberId = await readAuthorizedMemberId();

    if (memberId && isMemberSeller(detail.seller.id, memberId) && detail.medias.length > 0) {
        try {
            mediaReuseGrant = await issueProductMediaReuseGrant({
                memberId,
                productUuid: detail.product.id,
                medias: detail.medias.map((item) => ({
                    fileName: item.fileName,
                    fileSize: item.fileSize,
                    fileType: item.fileType,
                })),
            });
        } catch {
            mediaReuseGrant = undefined;
        }
    }

    return <ProductEditPage detail={detail} mediaReuseGrant={mediaReuseGrant} />;
}
