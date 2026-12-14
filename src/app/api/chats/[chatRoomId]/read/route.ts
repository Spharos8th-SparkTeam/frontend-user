import { markChatRoomReadApi } from "@/features/chat/api/ChatApi";

type ChatReadRouteContext = {
    params: Promise<{ chatRoomId: string }>;
};

// 읽음 처리는 메시지 수신 직후 호출되므로 서버 액션 새로고침을 쓰지 않는다.
export async function POST(_request: Request, context: ChatReadRouteContext) {
    const { chatRoomId } = await context.params;

    return Response.json(await markChatRoomReadApi(chatRoomId));
}
