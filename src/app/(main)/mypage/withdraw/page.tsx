import type { Metadata } from "next";
import { WithdrawPage } from "@/components/pages/WithdrawPage";

export const metadata: Metadata = {
    title: "회원 탈퇴 · ReSpark",
};

export default function Page() {
    return <WithdrawPage />;
}
