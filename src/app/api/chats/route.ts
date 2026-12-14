import { listChatRooms } from "@/features/chat/api/ChatApi";

// 채팅 목록은 클라이언트 useEffect에서 서버 액션 대신 호출한다.
export async function GET(request: Request) {
    const enrichProducts = new URL(request.url).searchParams.get("enrichProducts") !== "false";

    return Response.json(await listChatRooms({ enrichProducts }));
}
