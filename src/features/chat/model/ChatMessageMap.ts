import {
    CHAT_SYSTEM_CODE,
    CHAT_WARNING_CODE,
    isChatWarningSystemCode,
    type ChatMessage,
    type ChatPurchasePhase,
    type ChatSystemCode,
    type ChatWarningCode,
} from "@/features/chat/model/Chat";
import { resolveChatMediaUrl } from "@/features/chat/api/ResolveChatMediaUrl";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function readString(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function readUuid(value: unknown): string | undefined {
    const text = readString(value);

    if (!text) {
        return undefined;
    }

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text)) {
        return undefined;
    }

    return text;
}

function readChatMediaStringList(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean);
}

function readDateTime(value: unknown): string | undefined {
    if (typeof value === "string" && value.trim() !== "") {
        return value.trim();
    }

    // Jackson이 배열로 직렬화하는 경우 [y,m,d,h,mi,s,nano]
    if (Array.isArray(value) && value.length >= 3) {
        const [year, month, day, hour = 0, minute = 0, second = 0] = value;

        if (typeof year !== "number" || typeof month !== "number" || typeof day !== "number") {
            return undefined;
        }

        const iso = new Date(
            Date.UTC(
                year,
                month - 1,
                day,
                Number(hour) || 0,
                Number(minute) || 0,
                Number(second) || 0,
            ),
        );

        return Number.isNaN(iso.getTime()) ? undefined : iso.toISOString();
    }

    return undefined;
}

function mapSystemCode(value: unknown): ChatSystemCode | undefined {
    const text = readString(value);

    if (!text) {
        return undefined;
    }

    if ((Object.values(CHAT_SYSTEM_CODE) as string[]).includes(text)) {
        return text as ChatSystemCode;
    }

    return undefined;
}

function mapWarningCode(value: unknown): ChatWarningCode | undefined {
    const text = readString(value);

    if (!text) {
        return undefined;
    }

    if ((Object.values(CHAT_WARNING_CODE) as string[]).includes(text)) {
        return text as ChatWarningCode;
    }

    return undefined;
}

function warningSystemCodeFromWarning(warningCode: ChatWarningCode): ChatSystemCode {
    if (warningCode === CHAT_WARNING_CODE.PERSONAL_INFO) {
        return CHAT_SYSTEM_CODE.PERSONAL_INFO_WARNING;
    }

    return CHAT_SYSTEM_CODE.EXTERNAL_PAYMENT_WARNING;
}

// REST 전송 응답과 WebSocket 푸시가 같은 메시지 필드를 쓰도록 한곳에서 맞춘다.
export function mapChatMessage(raw: unknown, memberId: string): ChatMessage | null {
    if (!isRecord(raw)) {
        return null;
    }

    const messageId = readUuid(raw.messageId);
    const chatRoomId = readUuid(raw.chatRoomId);

    if (!messageId || !chatRoomId) {
        return null;
    }

    const warningCode = mapWarningCode(raw.warningCode);
    const systemCode =
        mapSystemCode(raw.systemCode) ??
        (warningCode ? warningSystemCodeFromWarning(warningCode) : undefined);
    const senderId = readUuid(raw.senderId);
    const mediaKeys = readChatMediaStringList(raw.mediaKeys);
    const mediaUrls = readChatMediaStringList(raw.mediaUrls);
    const mediaCount = Math.max(mediaKeys.length, mediaUrls.length);

    let sender: ChatMessage["sender"] = "peer";

    if (systemCode || warningCode || isChatWarningSystemCode(systemCode)) {
        sender = "system";
    } else if (senderId && senderId === memberId) {
        sender = "me";
    }

    return {
        id: messageId,
        roomId: chatRoomId,
        sender,
        content: readString(raw.content) ?? "",
        createdAt: readDateTime(raw.createdAt) ?? new Date().toISOString(),
        attachments: Array.from({ length: mediaCount }, (_, index) => {
            const key = mediaKeys[index] ?? "";
            const remoteUrl = mediaUrls[index] ?? "";
            const source = remoteUrl !== "" ? remoteUrl : key;
            const kindSource = key !== "" ? key : remoteUrl;
            const kind = /\.(mp4|mov)(?:\?|$)/i.test(kindSource)
                ? ("video" as const)
                : ("image" as const);

            return {
                id: `${messageId}-media-${index}`,
                name: (key || remoteUrl).split("/").pop() || key || remoteUrl,
                kind,
                // mediaUrls가 있으면 BE 공개 URL을 쓰고, 없으면 object key로 표시 URL을 만든다.
                url: source !== "" ? resolveChatMediaUrl(source) : undefined,
            };
        }),
        systemCode,
        warningCode,
        purchaseId: readUuid(raw.purchaseId),
        purchasePhase: undefined as ChatPurchasePhase | undefined,
    };
}
