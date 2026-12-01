import { Suspense } from "react";
import type { Metadata } from "next";
import { ChatPage } from "@/components/pages/ChatPage";

type ChatRoomRouteProps = {
    params: Promise<{ roomId: string }>;
};

export async function generateMetadata({ params }: ChatRoomRouteProps): Promise<Metadata> {
    const { roomId } = await params;

    return {
        title: "1:1 채팅 · ReSpark",
        description: `채팅방 ${roomId}`,
    };
}

export default function Page({ params }: ChatRoomRouteProps) {
    return (
        <Suspense fallback={<p className="text-sm text-[#6F675F]">채팅방을 불러오는 중</p>}>
            <ChatRoomRoute params={params} />
        </Suspense>
    );
}

async function ChatRoomRoute({ params }: ChatRoomRouteProps) {
    const { roomId } = await params;

    return <ChatPage roomId={roomId} />;
}
