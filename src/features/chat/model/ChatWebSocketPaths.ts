// 채팅 서비스 WebSocket(STOMP) 구독 목적지.
// 메시지 전송은 REST만 쓰고, WebSocket SEND 목적지는 두지 않는다.

export function buildChatRoomSubscribeDestination(chatRoomId: string): string {
    return `/topic/chats/${chatRoomId}`;
}
