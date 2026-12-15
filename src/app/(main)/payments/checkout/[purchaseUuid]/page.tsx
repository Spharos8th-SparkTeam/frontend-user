import { Suspense } from "react";
import type { Metadata } from "next";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import { PaymentCheckoutPage } from "@/components/pages/PaymentCheckoutPage";

type PaymentCheckoutRouteProps = {
    params: Promise<{ purchaseUuid: string }>;
};

export async function generateMetadata({
    params,
}: PaymentCheckoutRouteProps): Promise<Metadata> {
    const { purchaseUuid } = await params;

    return {
        title: "결제하기 · ReSpark",
        description: `구매 ${purchaseUuid} 결제`,
    };
}

export default function Page({ params }: PaymentCheckoutRouteProps) {
    return (
        <Suspense fallback={<PageSkeleton label="결제 정보를 불러오는 중" />}>
            <PaymentCheckoutRoute params={params} />
        </Suspense>
    );
}

async function PaymentCheckoutRoute({ params }: PaymentCheckoutRouteProps) {
    const { purchaseUuid } = await params;

    return <PaymentCheckoutPage purchaseUuid={purchaseUuid} />;
}
