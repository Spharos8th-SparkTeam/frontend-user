// 채팅 서비스 WebSocket(STOMP) 목적지.
// 백엔드 확정 경로가 바뀌면 이 파일만 맞춘다.

export function buildChatRoomSendDestination(chatRoomId: string): string {
    return `/app/chats/${chatRoomId}/messages`;
}

export function buildChatRoomSubscribeDestination(chatRoomId: string): string {
    return `/topic/chats/${chatRoomId}`;
}
