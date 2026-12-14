import type { Metadata } from "next";
import { NotificationInboxPage } from "@/components/pages/NotificationInboxPage";

export const metadata: Metadata = {
    title: "알림함 · ReSpark",
};

export default function Page() {
    return <NotificationInboxPage />;
}
