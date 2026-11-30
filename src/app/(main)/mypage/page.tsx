import type { Metadata } from "next";
import { MyPage } from "@/components/pages/MyPage";

export const metadata: Metadata = {
    title: "마이페이지 · ReSpark",
};

export default function Page() {
    return <MyPage />;
}
