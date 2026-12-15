import { Suspense, type ReactNode } from "react";
import { PageSkeleton } from "@/components/organisms/PageSkeleton";
import { ChatWebSocketSessionProvider } from "@/features/chat/model/ChatWebSocketSession";

export default function ChatLayout({ children }: { children: ReactNode }) {
    // Provider를 Suspense 밖에 둔다. fallback={children}이면 prerender 때 Provider 없이 ChatPage가 렌더된다.
    return (
        <ChatWebSocketSessionProvider>
            <Suspense fallback={<PageSkeleton label="채팅을 불러오는 중" />}>{children}</Suspense>
        </ChatWebSocketSessionProvider>
    );
}
