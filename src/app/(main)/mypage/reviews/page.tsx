import type { Metadata } from "next";
import { ReceivedReviewsPage } from "@/components/pages/ReceivedReviewsPage";

export const metadata: Metadata = {
    title: "받은 리뷰 · ReSpark",
};

export default function Page() {
    return <ReceivedReviewsPage />;
}
