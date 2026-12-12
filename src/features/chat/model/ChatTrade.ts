import {
    CHAT_PURCHASE_PHASE,
    CHAT_SYSTEM_CODE,
    type ChatMessage,
    type ChatPurchasePhase,
    type ChatRoom,
} from "@/features/chat/model/Chat";

export type ChatTradeSnapshot = {
    tradeId: string;
    phase: string;
    productId: string;
    productTitle: string;
    productPrice: number;
};

export function toChatPurchasePhase(phase: string): ChatPurchasePhase | undefined {
    if (phase === "REQUESTED") {
        return CHAT_PURCHASE_PHASE.AWAITING_ACCEPT;
    }

    if (phase === "AWAITING_PAYMENT") {
        return CHAT_PURCHASE_PHASE.ACCEPTED;
    }

    if (
        phase === "PAID" ||
        phase === "SHIPPING" ||
        phase === "DELIVERED" ||
        phase === "CONFIRMED" ||
        phase === "CANCEL_REQUESTED"
    ) {
        return CHAT_PURCHASE_PHASE.PAID;
    }

    if (phase === "CANCELED") {
        return CHAT_PURCHASE_PHASE.REJECTED;
    }

    return undefined;
}

export function applyChatTradeSnapshots(
    messages: ChatMessage[],
    snapshots: Record<string, ChatTradeSnapshot>,
    room?: Pick<ChatRoom, "productId" | "productTitle" | "productImageUrl" | "productPrice">,
): ChatMessage[] {
    return messages.map((message) => {
        const purchaseId = message.purchaseId?.trim() ?? "";
        const snapshot = purchaseId === "" ? undefined : snapshots[purchaseId];

        if (!message.systemCode || purchaseId === "") {
            return message;
        }

        const purchasePhase =
            (snapshot ? toChatPurchasePhase(snapshot.phase) : undefined) ?? message.purchasePhase;
        const productId = snapshot?.productId || message.purchaseProductId || room?.productId;
        const productTitle =
            snapshot?.productTitle || message.purchaseProductTitle || room?.productTitle;
        const productPrice =
            snapshot?.productPrice ?? message.purchaseProductPrice ?? room?.productPrice;
        const productImageUrl = message.purchaseProductImageUrl || room?.productImageUrl;

        return {
            ...message,
            purchasePhase,
            purchaseProductId: productId,
            purchaseProductTitle: productTitle,
            purchaseProductImageUrl: productImageUrl,
            purchaseProductPrice: productPrice,
        };
    });
}

export function collectChatTradeIds(messages: ChatMessage[]): string[] {
    const ids = new Set<string>();

    for (const message of messages) {
        if (
            message.purchaseId &&
            (message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REQUEST ||
                message.systemCode === CHAT_SYSTEM_CODE.PAYMENT_REQUEST ||
                message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REJECTED ||
                message.systemCode === CHAT_SYSTEM_CODE.PAYMENT_COMPLETED)
        ) {
            ids.add(message.purchaseId);
        }
    }

    return [...ids];
}
