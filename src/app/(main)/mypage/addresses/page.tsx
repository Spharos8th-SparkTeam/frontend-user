import type { Metadata } from "next";
import { ShippingAddressPage } from "@/components/pages/ShippingAddressPage";

export const metadata: Metadata = {
    title: "배송지 관리 · ReSpark",
};

export default function Page() {
    return <ShippingAddressPage />;
}
