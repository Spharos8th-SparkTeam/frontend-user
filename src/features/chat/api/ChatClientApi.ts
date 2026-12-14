import type {
    GetChatRoomResult,
    ListChatMessagesResult,
    ListChatRoomsResult,
    MarkChatRoomReadResult,
    SendChatMessageResult,
} from "@/features/chat/api/ChatApi";

const CHAT_CLIENT_PATH = "/api/chats";

async function requestChatClient<T>(
    path: string,
    init: RequestInit,
    fallbackMessage: string,
): Promise<T | { ok: false; message: string; fallbackMock: boolean }> {
    try {
        const response = await fetch(path, {
            cache: "no-store",
            credentials: "same-origin",
            ...init,
        });
        const body: unknown = await response.json();

        if (typeof body === "object" && body !== null) {
            return body as T;
        }

        return {
            ok: false,
            message: fallbackMessage,
            fallbackMock: false,
        };
    } catch {
        return {
            ok: false,
            message: fallbackMessage,
            fallbackMock: true,
        };
    }
}

export async function listChatRoomsClient(options?: {
    enrichProducts?: boolean;
}): Promise<ListChatRoomsResult> {
    const path =
        options?.enrichProducts === false
            ? `${CHAT_CLIENT_PATH}?enrichProducts=false`
            : CHAT_CLIENT_PATH;

    return requestChatClient<ListChatRoomsResult>(
        path,
        { method: "GET" },
        "채팅 목록을 불러오지 못했어요.",
    );
}

export async function getChatRoomClient(chatRoomId: string): Promise<GetChatRoomResult> {
    return requestChatClient<GetChatRoomResult>(
        `${CHAT_CLIENT_PATH}/${encodeURIComponent(chatRoomId)}`,
        { method: "GET" },
        "채팅방을 불러오지 못했어요.",
    );
}

export async function listChatMessagesClient(chatRoomId: string): Promise<ListChatMessagesResult> {
    return requestChatClient<ListChatMessagesResult>(
        `${CHAT_CLIENT_PATH}/${encodeURIComponent(chatRoomId)}/messages`,
        { method: "GET" },
        "메시지를 불러오지 못했어요.",
    );
}

export async function sendChatMessageClient(input: {
    chatRoomId: string;
    content: string;
    mediaKeys?: string[];
}): Promise<SendChatMessageResult> {
    return requestChatClient<SendChatMessageResult>(
        `${CHAT_CLIENT_PATH}/${encodeURIComponent(input.chatRoomId)}/messages`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                content: input.content,
                mediaKeys: input.mediaKeys ?? [],
            }),
        },
        "메시지를 보내지 못했어요.",
    );
}

export async function markChatRoomReadClient(chatRoomId: string): Promise<MarkChatRoomReadResult> {
    return requestChatClient<MarkChatRoomReadResult>(
        `${CHAT_CLIENT_PATH}/${encodeURIComponent(chatRoomId)}/read`,
        { method: "POST" },
        "읽음 처리에 실패했어요.",
    );
}
