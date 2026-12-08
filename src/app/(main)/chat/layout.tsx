import { Suspense, type ReactNode } from "react";
import { ChatWebSocketSessionProvider } from "@/features/chat/model/ChatWebSocketSession";

export default function ChatLayout({ children }: { children: ReactNode }) {
    // Provider를 Suspense 밖에 둔다. fallback={children}이면 prerender 때 Provider 없이 ChatPage가 렌더된다.
    return (
        <ChatWebSocketSessionProvider>
            <Suspense fallback={null}>{children}</Suspense>
        </ChatWebSocketSessionProvider>
    );
}
