import type { Metadata } from "next";
import { Suspense } from "react";
import { BankAccountPage } from "@/components/pages/BankAccountPage";
import { BankAccountTemplate } from "@/components/templates/BankAccountTemplate";

export const metadata: Metadata = {
    title: "계좌 관리 · ReSpark",
};

export default function Page() {
    return (
        <Suspense
            fallback={
                <BankAccountTemplate description="계좌 정보를 불러오는 중이에요." actions={null}>
                    <p className="text-sm text-clay-muted">잠시만 기다려 주세요.</p>
                </BankAccountTemplate>
            }
        >
            <BankAccountPage />
        </Suspense>
    );
}
