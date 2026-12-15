import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import { BankAccountPage } from "@/components/pages/BankAccountPage";

export const metadata: Metadata = {
    title: "계좌 관리 · ReSpark",
};

export default function Page() {
    return (
        <Suspense fallback={<PageSkeleton label="계좌 정보를 불러오는 중" />}>
            <BankAccountPage />
        </Suspense>
    );
}
