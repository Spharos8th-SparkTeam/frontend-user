import { isChatPurchaseSystemCode, type ChatPurchaseSystemCode } from "@/features/chat/model/Chat";

const PENDING_SYSTEM_MESSAGE_KEY_PREFIX = "respark-chat-pending-system";

export type PendingChatSystemMessage = {
    purchaseId: string;
    systemCode: ChatPurchaseSystemCode;
    productTitle?: string;
};

function pendingKey(chatRoomId: string): string {
    return `${PENDING_SYSTEM_MESSAGE_KEY_PREFIX}:${chatRoomId.trim()}`;
}

export function readPendingChatSystemMessage(chatRoomId: string): PendingChatSystemMessage | null {
    if (typeof window === "undefined") {
        return null;
    }

    try {
        const raw = window.sessionStorage.getItem(pendingKey(chatRoomId));
        const parsed = raw ? (JSON.parse(raw) as Partial<PendingChatSystemMessage>) : null;
        const purchaseId = parsed?.purchaseId?.trim() ?? "";
        const systemCode = parsed?.systemCode ?? "";

        if (!purchaseId || !isChatPurchaseSystemCode(systemCode)) {
            return null;
        }

        return {
            purchaseId,
            systemCode,
            productTitle: parsed?.productTitle?.trim() || undefined,
        };
    } catch {
        return null;
    }
}

export function writePendingChatSystemMessage(
    chatRoomId: string,
    pending: PendingChatSystemMessage | null,
): void {
    if (typeof window === "undefined") {
        return;
    }

    const key = pendingKey(chatRoomId);

    if (!pending) {
        window.sessionStorage.removeItem(key);
        return;
    }

    window.sessionStorage.setItem(key, JSON.stringify(pending));
}
