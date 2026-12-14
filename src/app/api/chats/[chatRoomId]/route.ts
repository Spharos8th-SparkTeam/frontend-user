import { getChatRoom } from "@/features/chat/api/ChatApi";

type ChatRoomRouteContext = {
    params: Promise<{ chatRoomId: string }>;
};

// 채팅방 단건 조회는 클라이언트에서 서버 액션 대신 호출한다.
export async function GET(_request: Request, context: ChatRoomRouteContext) {
    const { chatRoomId } = await context.params;

    return Response.json(await getChatRoom(chatRoomId));
}
