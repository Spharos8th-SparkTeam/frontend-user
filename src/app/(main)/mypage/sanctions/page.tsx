import type { Metadata } from "next";
import { ShopSanctionPage } from "@/components/pages/ShopSanctionPage";

export const metadata: Metadata = {
    title: "제재 내역 · ReSpark",
};

export default function Page() {
    return <ShopSanctionPage />;
}
