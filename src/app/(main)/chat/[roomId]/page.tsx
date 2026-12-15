import { Suspense } from "react";
import type { Metadata } from "next";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import { ChatPage } from "@/components/pages/ChatPage";

type ChatRoomRouteProps = {
    params: Promise<{ roomId: string }>;
};

// 동적 roomId 때문에 usePathname 등이 prerender에서 막히지 않게 한다.
export const instant = false;

export async function generateMetadata({ params }: ChatRoomRouteProps): Promise<Metadata> {
    const { roomId } = await params;

    return {
        title: "1:1 채팅 · ReSpark",
        description: `채팅방 ${roomId}`,
    };
}

export default function Page({ params }: ChatRoomRouteProps) {
    return (
        <Suspense fallback={<PageSkeleton label="채팅방을 불러오는 중" />}>
            <ChatRoomRoute params={params} />
        </Suspense>
    );
}

async function ChatRoomRoute({ params }: ChatRoomRouteProps) {
    const { roomId } = await params;

    return <ChatPage roomId={roomId} />;
}
