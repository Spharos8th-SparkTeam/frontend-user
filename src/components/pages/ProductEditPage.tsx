"use client";

import { Button } from "@/components/atoms/Button";
import { SellPage } from "@/components/pages/SellPage";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import type { ProductDetail } from "@/features/product/api/GetProductDetail";
import { isMemberSeller } from "@/features/product/model/Seller";

type ProductEditPageProps = {
    detail: ProductDetail;
    // 서버에서 발급한 미디어 재사용 grant. 저장 시 조회수 GET 없이 소유·키를 검증한다.
    mediaReuseGrant?: string;
};

export function ProductEditPage({ detail, mediaReuseGrant }: ProductEditPageProps) {
    const { member } = useMemberSession();

    // 로그인 확인은 MemberAccessGate가 먼저 하므로 여기서는 내 상품인지만 본다.
    if (!member) {
        return null;
    }

    if (!isMemberSeller(detail.seller.id, member.memberId)) {
        return (
            <div className="mx-auto flex w-full max-w-xl flex-col items-start gap-4 pt-8">
                <p className="text-sm text-[#29264B]">내가 등록한 상품만 수정할 수 있어요.</p>
                <Button href={`/products/${detail.product.id}`} variant="secondary">
                    상품으로 돌아가기
                </Button>
            </div>
        );
    }

    return <SellPage editing={detail} mediaReuseGrant={mediaReuseGrant} />;
}
