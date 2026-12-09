export const CHAT_SYSTEM_CODE = {
    PURCHASE_REQUEST: "PURCHASE_REQUEST",
    PAYMENT_REQUEST: "PAYMENT_REQUEST",
    PURCHASE_REJECTED: "PURCHASE_REJECTED",
    PAYMENT_COMPLETED: "PAYMENT_COMPLETED",
} as const;

export type ChatSystemCode = (typeof CHAT_SYSTEM_CODE)[keyof typeof CHAT_SYSTEM_CODE];

export const CHAT_PURCHASE_PHASE = {
    AWAITING_ACCEPT: "AWAITING_ACCEPT",
    ACCEPTED: "ACCEPTED",
    REJECTED: "REJECTED",
    PAID: "PAID",
} as const;

export type ChatPurchasePhase = (typeof CHAT_PURCHASE_PHASE)[keyof typeof CHAT_PURCHASE_PHASE];

export const CHAT_ROLE = {
    BUYER: "buyer",
    SELLER: "seller",
} as const;

export type ChatRole = (typeof CHAT_ROLE)[keyof typeof CHAT_ROLE];

export type ChatAttachment = {
    id: string;
    name: string;
    kind: "image" | "video";
    // S3 object key 또는 절대 URL을 표시용 URL로 만든 값.
    url?: string;
    // 로컬 선택 파일. 실채팅 전송 전 S3 업로드에 쓴다.
    file?: File;
};

export type ChatMessage = {
    id: string;
    roomId: string;
    sender: "me" | "peer" | "system";
    content: string;
    createdAt: string;
    translatedContent?: string;
    attachments?: ChatAttachment[];
    systemCode?: ChatSystemCode;
    purchaseId?: string;
    purchasePhase?: ChatPurchasePhase;
    // 구매 신청 시점 상품 스냅샷. 방의 현재 상품과 섞지 않는다.
    purchaseProductId?: string;
    purchaseProductTitle?: string;
    purchaseProductImageUrl?: string;
    purchaseProductPrice?: number;
};

export type ChatRoom = {
    id: string;
    productId: string;
    productTitle: string;
    productImageUrl: string;
    productPrice: number;
    productStatus: string;
    sellerId: string;
    peerName: string;
    peerHandle: string;
    myRole: ChatRole;
    lastMessage: string;
    lastMessageAt: string;
    unreadCount: number;
};

export const CHAT_MEDIA_ACCEPT = ".png,.jpg,.jpeg,.mp4,.mov";
export const CHAT_MEDIA_MAX = 10;
export const CHAT_RATE_LIMIT_COUNT = 5;
export const CHAT_RATE_LIMIT_WINDOW_MS = 1_000;
export const CHAT_RATE_LIMIT_FREEZE_MS = 10_000;

export function isAllowedChatMedia(file: File): boolean {
    const contentType = file.type.trim().toLowerCase();

    if (
        contentType === "image/png" ||
        contentType === "image/jpeg" ||
        contentType === "video/mp4" ||
        contentType === "video/quicktime"
    ) {
        return true;
    }

    // contentType이 비어 있는 환경에서는 확장자로 허용한다.
    const name = file.name.toLowerCase();
    return (
        name.endsWith(".png") ||
        name.endsWith(".jpg") ||
        name.endsWith(".jpeg") ||
        name.endsWith(".mp4") ||
        name.endsWith(".mov")
    );
}

export function toChatAttachmentKind(file: File): ChatAttachment["kind"] {
    const name = file.name.toLowerCase();

    if (name.endsWith(".mp4") || name.endsWith(".mov")) {
        return "video";
    }

    return "image";
}

export function getChatHref(roomId?: string): string {
    return roomId ? `/chat/${roomId}` : "/chat";
}

export function canShowPurchaseActions(message: ChatMessage, myRole: ChatRole): boolean {
    return (
        myRole === CHAT_ROLE.SELLER &&
        message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REQUEST &&
        message.purchasePhase === CHAT_PURCHASE_PHASE.AWAITING_ACCEPT
    );
}

export function canShowPaymentAction(message: ChatMessage, myRole: ChatRole): boolean {
    return (
        myRole === CHAT_ROLE.BUYER &&
        message.systemCode === CHAT_SYSTEM_CODE.PAYMENT_REQUEST &&
        message.purchasePhase === CHAT_PURCHASE_PHASE.ACCEPTED &&
        Boolean(message.purchaseId?.trim())
    );
}
