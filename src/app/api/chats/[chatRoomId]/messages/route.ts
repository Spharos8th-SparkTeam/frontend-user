import { listChatMessages, sendChatMessageApi } from "@/features/chat/api/ChatApi";

type ChatMessagesRouteContext = {
    params: Promise<{ chatRoomId: string }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

// 메시지 목록은 전송·수신 때마다 다시 불러도 현재 채팅 화면을 다시 그리지 않게 한다.
export async function GET(_request: Request, context: ChatMessagesRouteContext) {
    const { chatRoomId } = await context.params;

    return Response.json(await listChatMessages(chatRoomId));
}

export async function POST(request: Request, context: ChatMessagesRouteContext) {
    const { chatRoomId } = await context.params;
    let body: unknown;

    try {
        body = await request.json();
    } catch {
        return Response.json({
            ok: false,
            message: "메시지 요청 본문이 올바르지 않아요.",
            fallbackMock: false,
        });
    }

    const content = isRecord(body) && typeof body.content === "string" ? body.content : "";
    const mediaKeys =
        isRecord(body) && Array.isArray(body.mediaKeys)
            ? body.mediaKeys.filter((item): item is string => typeof item === "string")
            : [];

    return Response.json(
        await sendChatMessageApi({
            chatRoomId,
            content,
            mediaKeys,
        }),
    );
}
