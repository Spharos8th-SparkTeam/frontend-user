import type { Metadata } from "next";
import { BankAccountPage } from "@/components/pages/BankAccountPage";

export const metadata: Metadata = {
    title: "계좌 관리 · ReSpark",
};

export default function Page() {
    return <BankAccountPage />;
}
