import type { Metadata } from "next";
import { ChatPage } from "@/components/pages/ChatPage";

export const metadata: Metadata = {
    title: "1:1 채팅 · ReSpark",
};

export default function Page() {
    return <ChatPage />;
}
