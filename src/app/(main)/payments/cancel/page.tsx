import { Suspense } from "react";
import type { Metadata } from "next";
import { PaymentResultPage } from "@/components/pages/PaymentResultPage";

export const metadata: Metadata = {
    title: "결제 취소 · ReSpark",
};

export default function Page() {
    return (
        <Suspense fallback={<p className="text-sm text-clay-muted">결제 결과를 불러오는 중</p>}>
            <PaymentResultPage kind="cancel" />
        </Suspense>
    );
}
