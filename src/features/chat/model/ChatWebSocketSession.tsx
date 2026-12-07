"use client";

import {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useSyncExternalStore,
    type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import {
    connectChatWebSocket,
    disconnectChatWebSocket,
    getChatWebSocketStatus,
    resetChatWebSocketReconnectPause,
    sendChatRoomMessage,
    subscribeChatRoom,
    subscribeChatWebSocketStatus,
    type ChatRoomMessageHandler,
    type ChatWebSocketStatus,
} from "@/features/chat/api/ChatWebSocketClient";

type ChatWebSocketSessionValue = {
    status: ChatWebSocketStatus;
    sendRoomMessage: (chatRoomId: string, body: unknown) => boolean;
};

const ChatWebSocketSessionContext = createContext<ChatWebSocketSessionValue | null>(null);

function subscribeStatus(onStoreChange: () => void) {
    return subscribeChatWebSocketStatus(() => onStoreChange());
}

function isChatPath(pathname: string | null): boolean {
    if (!pathname) {
        return false;
    }

    return pathname === "/chat" || pathname.startsWith("/chat/");
}

export function ChatWebSocketSessionProvider({ children }: { children: ReactNode }) {
    const { member } = useMemberSession();
    const pathname = usePathname();
    const onChat = isChatPath(pathname);
    const status = useSyncExternalStore(
        subscribeStatus,
        getChatWebSocketStatus,
        () => "idle" as ChatWebSocketStatus,
    );

    useEffect(() => {
        if (!member || !onChat) {
            disconnectChatWebSocket();
            return;
        }

        // Fast Refresh cleanup마다 disconnect 하면 pause가 풀려 에러가 다시 폭주한다.
        void connectChatWebSocket();
    }, [member?.memberId, member?.email, onChat]);

    useEffect(() => {
        if (!member) {
            resetChatWebSocketReconnectPause();
        }
    }, [member]);

    const value = useMemo<ChatWebSocketSessionValue>(
        () => ({
            status,
            sendRoomMessage: sendChatRoomMessage,
        }),
        [status],
    );

    return (
        <ChatWebSocketSessionContext.Provider value={value}>
            {children}
        </ChatWebSocketSessionContext.Provider>
    );
}

export function useChatWebSocketSession(): ChatWebSocketSessionValue {
    const value = useContext(ChatWebSocketSessionContext);

    if (!value) {
        throw new Error("ChatWebSocketSessionProvider가 없습니다.");
    }

    return value;
}

// 채팅방에 들어가 있는 동안 해당 방 메시지를 구독한다.
export function useChatRoomSubscription(
    chatRoomId: string | undefined,
    onMessage: ChatRoomMessageHandler,
): ChatWebSocketStatus {
    const { status } = useChatWebSocketSession();
    const handlerRef = useRef(onMessage);
    handlerRef.current = onMessage;

    useEffect(() => {
        const roomId = chatRoomId?.trim() ?? "";

        if (roomId === "") {
            return;
        }

        return subscribeChatRoom(roomId, (payload, raw) => {
            handlerRef.current(payload, raw);
        });
    }, [chatRoomId]);

    return status;
}
