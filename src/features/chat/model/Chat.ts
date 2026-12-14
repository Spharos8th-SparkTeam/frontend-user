export const CHAT_SYSTEM_CODE = {
    PURCHASE_REQUEST: "PURCHASE_REQUEST",
    PAYMENT_REQUEST: "PAYMENT_REQUEST",
    PURCHASE_REJECTED: "PURCHASE_REJECTED",
    PAYMENT_COMPLETED: "PAYMENT_COMPLETED",
    EXTERNAL_PAYMENT_WARNING: "EXTERNAL_PAYMENT_WARNING",
    PERSONAL_INFO_WARNING: "PERSONAL_INFO_WARNING",
} as const;

export type ChatSystemCode = (typeof CHAT_SYSTEM_CODE)[keyof typeof CHAT_SYSTEM_CODE];

export const CHAT_WARNING_CODE = {
    EXTERNAL_PAYMENT: "EXTERNAL_PAYMENT",
    PERSONAL_INFO: "PERSONAL_INFO",
} as const;

export type ChatWarningCode = (typeof CHAT_WARNING_CODE)[keyof typeof CHAT_WARNING_CODE];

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
    // 업로드가 끝난 S3 object key. 부분 실패 후 재시도 시 다시 올리지 않는다.
    objectKey?: string;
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
    warningCode?: ChatWarningCode;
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
    productPrice?: number;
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
export const CHAT_MESSAGE_MAX_LENGTH = 2_000;

export function isChatWarningSystemCode(systemCode: ChatSystemCode | undefined): boolean {
    return (
        systemCode === CHAT_SYSTEM_CODE.EXTERNAL_PAYMENT_WARNING ||
        systemCode === CHAT_SYSTEM_CODE.PERSONAL_INFO_WARNING
    );
}

export function isChatTradeSystemCode(systemCode: ChatSystemCode | undefined): boolean {
    return (
        systemCode === CHAT_SYSTEM_CODE.PURCHASE_REQUEST ||
        systemCode === CHAT_SYSTEM_CODE.PAYMENT_REQUEST ||
        systemCode === CHAT_SYSTEM_CODE.PURCHASE_REJECTED ||
        systemCode === CHAT_SYSTEM_CODE.PAYMENT_COMPLETED
    );
}

// 구매 서비스 TradePhase를 채팅 카드 버튼 조건으로 바꾼다.
export function toChatPurchasePhaseFromTradePhase(
    phase: string | undefined,
): ChatPurchasePhase | undefined {
    if (phase === "REQUESTED") {
        return CHAT_PURCHASE_PHASE.AWAITING_ACCEPT;
    }

    if (phase === "AWAITING_PAYMENT") {
        return CHAT_PURCHASE_PHASE.ACCEPTED;
    }

    if (phase === "CANCELED") {
        return CHAT_PURCHASE_PHASE.REJECTED;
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

    return undefined;
}

const CHAT_MEDIA_CONTENT_TYPE_BY_EXTENSION: Readonly<Record<string, string>> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    mp4: "video/mp4",
    mov: "video/quicktime",
};

const CHAT_MEDIA_ALLOWED_CONTENT_TYPES = new Set([
    "image/png",
    "image/jpeg",
    "video/mp4",
    "video/quicktime",
]);

function readChatMediaExtension(fileName: string): string {
    const normalized = fileName.trim().toLowerCase();
    const dotIndex = normalized.lastIndexOf(".");

    if (dotIndex < 0 || dotIndex === normalized.length - 1) {
        return "";
    }

    return normalized.slice(dotIndex + 1);
}

// MIME이 비거나 허용 목록 밖이어도 확장자로 보정한다. 첨부·업로드가 같은 기준을 쓰게 한다.
export function readChatMediaContentType(file: File): string | undefined {
    const contentType = file.type.trim().toLowerCase().split(";")[0]?.trim() ?? "";

    if (CHAT_MEDIA_ALLOWED_CONTENT_TYPES.has(contentType)) {
        return contentType;
    }

    return CHAT_MEDIA_CONTENT_TYPE_BY_EXTENSION[readChatMediaExtension(file.name)];
}

export function isAllowedChatMedia(file: File): boolean {
    return Boolean(readChatMediaContentType(file));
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

export const CHAT_PURCHASE_SYSTEM_CODE = {
    PURCHASE_REQUEST: CHAT_SYSTEM_CODE.PURCHASE_REQUEST,
    PAYMENT_REQUEST: CHAT_SYSTEM_CODE.PAYMENT_REQUEST,
    PURCHASE_REJECTED: CHAT_SYSTEM_CODE.PURCHASE_REJECTED,
} as const;

export type ChatPurchaseSystemCode =
    (typeof CHAT_PURCHASE_SYSTEM_CODE)[keyof typeof CHAT_PURCHASE_SYSTEM_CODE];

export function isChatPurchaseSystemCode(
    value: string | undefined,
): value is ChatPurchaseSystemCode {
    return (
        typeof value === "string" &&
        (Object.values(CHAT_PURCHASE_SYSTEM_CODE) as string[]).includes(value)
    );
}

// 구매 서비스 상태 조회(#154) 전: 같은 purchaseId의 거절·결제 요청·결제 완료 카드로 단계를 읽는다.
export function applyChatPurchasePhase(messages: ChatMessage[]): ChatMessage[] {
    const rejectedPurchaseIds = new Set<string>();
    const acceptedPurchaseIds = new Set<string>();
    const paidPurchaseIds = new Set<string>();

    for (const message of messages) {
        const purchaseId = message.purchaseId?.trim();

        if (!purchaseId) {
            continue;
        }

        if (message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REJECTED) {
            rejectedPurchaseIds.add(purchaseId);
        }

        if (message.systemCode === CHAT_SYSTEM_CODE.PAYMENT_REQUEST) {
            acceptedPurchaseIds.add(purchaseId);
        }

        if (message.systemCode === CHAT_SYSTEM_CODE.PAYMENT_COMPLETED) {
            paidPurchaseIds.add(purchaseId);
        }
    }

    return messages.map((message) => {
        const purchaseId = message.purchaseId?.trim();

        if (!purchaseId || !message.systemCode) {
            return message;
        }

        if (rejectedPurchaseIds.has(purchaseId)) {
            return { ...message, purchasePhase: CHAT_PURCHASE_PHASE.REJECTED };
        }

        // 결제 완료는 승인보다 우선한다. 완료된 거래의 결제하기를 다시 열지 않는다.
        if (paidPurchaseIds.has(purchaseId)) {
            return { ...message, purchasePhase: CHAT_PURCHASE_PHASE.PAID };
        }

        if (acceptedPurchaseIds.has(purchaseId)) {
            return { ...message, purchasePhase: CHAT_PURCHASE_PHASE.ACCEPTED };
        }

        if (message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REQUEST) {
            return { ...message, purchasePhase: CHAT_PURCHASE_PHASE.AWAITING_ACCEPT };
        }

        return message;
    });
}
