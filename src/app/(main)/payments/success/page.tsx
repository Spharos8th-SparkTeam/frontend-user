import { Suspense } from "react";
import type { Metadata } from "next";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import { PaymentResultPage } from "@/components/pages/PaymentResultPage";

export const metadata: Metadata = {
    title: "결제 완료 확인 · ReSpark",
};

export default function Page() {
    return (
        <Suspense fallback={<PageSkeleton label="결제 결과를 불러오는 중" />}>
            <PaymentResultPage kind="success" />
        </Suspense>
    );
}
