import type { Metadata } from "next";
import { ChatPage } from "@/components/pages/ChatPage";

export const metadata: Metadata = {
    title: "1:1 채팅 · ReSpark",
};

// 동적 URL·클라이언트 훅이 prerender를 막지 않게 요청 시점에 렌더한다.
export const instant = false;

export default function Page() {
    return <ChatPage />;
}
