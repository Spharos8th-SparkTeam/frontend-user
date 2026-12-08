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
import { useMemberSession } from "@/features/auth/model/MemberSession";
import {
    connectChatWebSocket,
    disconnectChatWebSocket,
    getChatWebSocketStatus,
    resetChatWebSocketReconnectPause,
    subscribeChatRoom,
    subscribeChatWebSocketStatus,
    type ChatRoomMessageHandler,
    type ChatWebSocketStatus,
} from "@/features/chat/api/ChatWebSocketClient";

type ChatWebSocketSessionValue = {
    status: ChatWebSocketStatus;
};

const ChatWebSocketSessionContext = createContext<ChatWebSocketSessionValue | null>(null);

function subscribeStatus(onStoreChange: () => void) {
    return subscribeChatWebSocketStatus(() => onStoreChange());
}

export function ChatWebSocketSessionProvider({ children }: { children: ReactNode }) {
    const { member } = useMemberSession();
    const status = useSyncExternalStore(
        subscribeStatus,
        getChatWebSocketStatus,
        () => "idle" as ChatWebSocketStatus,
    );

    useEffect(() => {
        // chat layout에만 두므로 경로 검사 없이 로그인 시 연결한다.
        if (!member) {
            disconnectChatWebSocket();
            return;
        }

        void connectChatWebSocket();

        // 채팅 화면 이탈(Provider 언마운트) 시 소켓·재연결 타이머를 정리한다.
        return () => {
            disconnectChatWebSocket();
        };
    }, [member?.memberId, member?.email]);

    useEffect(() => {
        if (!member) {
            resetChatWebSocketReconnectPause();
        }
    }, [member]);

    // 메시지 전송은 REST만 쓴다. WebSocket은 연결·구독·수신용이다.
    const value = useMemo<ChatWebSocketSessionValue>(() => ({ status }), [status]);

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
