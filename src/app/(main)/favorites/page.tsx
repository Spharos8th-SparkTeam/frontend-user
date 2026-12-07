import type { Metadata } from "next";
import { FavoritesPage } from "@/components/pages/FavoritesPage";

export const metadata: Metadata = {
    title: "찜한 상품 · ReSpark",
};

export default function Page() {
    return <FavoritesPage />;
}
