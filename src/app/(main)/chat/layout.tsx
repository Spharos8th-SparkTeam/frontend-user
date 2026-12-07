import { Suspense, type ReactNode } from "react";
import { ChatWebSocketSessionProvider } from "@/features/chat/model/ChatWebSocketSession";

function ChatWebSocketShell({ children }: { children: ReactNode }) {
    return <ChatWebSocketSessionProvider>{children}</ChatWebSocketSessionProvider>;
}

export default function ChatLayout({ children }: { children: ReactNode }) {
    // /chat/[roomId] 등 동적 세그먼트에서 URL 훅·클라이언트 세션이 prerender를 막지 않게 한다.
    return (
        <Suspense fallback={children}>
            <ChatWebSocketShell>{children}</ChatWebSocketShell>
        </Suspense>
    );
}
