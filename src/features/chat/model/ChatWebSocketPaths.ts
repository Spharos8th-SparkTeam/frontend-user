// 채팅 서비스 WebSocket(STOMP) 구독 목적지.
// backend-chat: /user/queue/rooms/{chatRoomId}. /topic/chats·/topic/rooms 는 거절된다.
// 메시지 전송은 REST만 쓰고, WebSocket SEND 목적지는 두지 않는다.

const ROOM_USER_SUBSCRIBE_PREFIX = "/user/queue/rooms/";

const CHAT_ROOM_UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// 서버가 UUID를 소문자로 정규화하므로 구독 destination도 소문자로 맞춘다.
export function normalizeChatRoomId(chatRoomId: string): string | null {
    const trimmed = chatRoomId.trim().toLowerCase();

    if (!CHAT_ROOM_UUID_PATTERN.test(trimmed)) {
        return null;
    }

    return trimmed;
}

export function buildChatRoomSubscribeDestination(chatRoomId: string): string | null {
    const roomId = normalizeChatRoomId(chatRoomId);

    if (!roomId) {
        return null;
    }

    return `${ROOM_USER_SUBSCRIBE_PREFIX}${roomId}`;
}
