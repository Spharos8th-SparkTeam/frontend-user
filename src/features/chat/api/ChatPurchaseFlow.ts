"use server";

import { createChatSystemMessageApi, listChatMessages } from "@/features/chat/api/ChatApi";
import {
    CHAT_PURCHASE_PHASE,
    CHAT_PURCHASE_SYSTEM_CODE,
    CHAT_SYSTEM_CODE,
    type ChatMessage,
    type ChatPurchaseSystemCode,
} from "@/features/chat/model/Chat";
import {
    acceptOrderTrade,
    rejectOrderTrade,
    requestOrderTrade,
} from "@/features/order/api/TradeActionApi";
import { fetchTradeDetail } from "@/features/order/api/TradeApi";
import { ORDER_TAB } from "@/features/order/model/Order";

export type ChatPurchaseFlowResult =
    | {
          ok: true;
          purchaseId: string;
          systemMessage?: ChatMessage;
          systemMessageFailed: boolean;
          notice: string;
      }
    | { ok: false; message: string; purchaseId?: string };

const SYSTEM_MESSAGE_RETRY_NOTICE =
    "거래는 처리됐지만 채팅 카드를 남기지 못했어요. 다시 시도해 주세요.";

function readPurchaseSystemContent(
    systemCode: ChatPurchaseSystemCode,
    productTitle?: string,
): string {
    if (systemCode === CHAT_PURCHASE_SYSTEM_CODE.PURCHASE_REQUEST) {
        const title = productTitle?.trim();

        return title
            ? `${title} 구매를 신청합니다. 판매 승인을 부탁드려요.`
            : "구매를 신청합니다. 수락해 주세요.";
    }

    if (systemCode === CHAT_PURCHASE_SYSTEM_CODE.PAYMENT_REQUEST) {
        return "판매자가 구매를 승인했어요. 결제를 진행해 주세요.";
    }

    return "판매자가 구매 신청을 거절했습니다. 상품은 판매중으로 유지됩니다.";
}

async function createPurchaseSystemMessage(input: {
    chatRoomId: string;
    purchaseId: string;
    systemCode: ChatPurchaseSystemCode;
    productTitle?: string;
}): Promise<ChatPurchaseFlowResult> {
    const created = await createChatSystemMessageApi({
        chatRoomId: input.chatRoomId,
        systemCode: input.systemCode,
        purchaseId: input.purchaseId,
        content: readPurchaseSystemContent(input.systemCode, input.productTitle),
    });

    if (!created.ok) {
        return {
            ok: true,
            purchaseId: input.purchaseId,
            systemMessageFailed: true,
            notice: created.message.trim() || SYSTEM_MESSAGE_RETRY_NOTICE,
        };
    }

    return {
        ok: true,
        purchaseId: input.purchaseId,
        systemMessage: created.message,
        systemMessageFailed: false,
        notice: "",
    };
}

export async function retryChatPurchaseSystemMessage(input: {
    chatRoomId: string;
    purchaseId: string;
    systemCode: ChatPurchaseSystemCode;
    productTitle?: string;
}): Promise<ChatPurchaseFlowResult> {
    return createPurchaseSystemMessage(input);
}

function readReusablePurchaseNotice(phase: string | undefined): string {
    if (phase === "AWAITING_PAYMENT") {
        return "이미 승인된 구매가 있어요. 결제를 진행해 주세요.";
    }

    if (
        phase === "PAID" ||
        phase === "SHIPPING" ||
        phase === "DELIVERED" ||
        phase === "CONFIRMED" ||
        phase === "CANCEL_REQUESTED"
    ) {
        return "이미 진행 중인 구매가 있어요.";
    }

    return "이미 구매 신청이 진행 중이에요.";
}

// 거절·취소가 아닌 거래는 같은 방의 활성 신청으로 본다. 상세를 못 읽으면 채팅 카드 상태로 재사용한다.
async function findReusableChatPurchase(
    chatRoomId: string,
): Promise<{ purchaseId: string; phase?: string } | { error: string } | null> {
    const listed = await listChatMessages(chatRoomId);

    if (!listed.ok) {
        return {
            error: listed.message || "기존 구매 신청을 확인하지 못했어요. 다시 시도해 주세요.",
        };
    }

    for (let index = listed.messages.length - 1; index >= 0; index -= 1) {
        const message = listed.messages[index];
        const purchaseId = message.purchaseId?.trim() ?? "";

        if (message.systemCode !== CHAT_SYSTEM_CODE.PURCHASE_REQUEST || purchaseId === "") {
            continue;
        }

        if (message.purchasePhase === CHAT_PURCHASE_PHASE.REJECTED) {
            continue;
        }

        try {
            const order = await fetchTradeDetail(purchaseId, ORDER_TAB.BUY);

            if (order.phase === "CANCELED") {
                continue;
            }

            return { purchaseId, phase: order.phase };
        } catch {
            if (
                message.purchasePhase === CHAT_PURCHASE_PHASE.AWAITING_ACCEPT ||
                message.purchasePhase === CHAT_PURCHASE_PHASE.ACCEPTED ||
                message.purchasePhase === CHAT_PURCHASE_PHASE.PAID
            ) {
                return { purchaseId, phase: message.purchasePhase };
            }
        }
    }

    return null;
}

// 구매 신청 성공 뒤에 PURCHASE_REQUEST 카드를 남긴다. 구매 서비스 outbox와 같은 코드라 재호출은 기존 카드를 반환한다.
export async function requestChatPurchase(input: {
    productId: string;
    chatRoomId: string;
    buyerNickname: string;
    sellerNickname: string;
    productTitle?: string;
}): Promise<ChatPurchaseFlowResult> {
    const reusable = await findReusableChatPurchase(input.chatRoomId);

    if (reusable && "error" in reusable) {
        return { ok: false, message: reusable.error };
    }

    if (reusable) {
        const created = await createPurchaseSystemMessage({
            chatRoomId: input.chatRoomId,
            purchaseId: reusable.purchaseId,
            systemCode: CHAT_PURCHASE_SYSTEM_CODE.PURCHASE_REQUEST,
            productTitle: input.productTitle,
        });

        if (created.ok && !created.systemMessageFailed) {
            return {
                ...created,
                notice: readReusablePurchaseNotice(reusable.phase),
            };
        }

        return created;
    }

    const requested = await requestOrderTrade({
        productId: input.productId,
        chatRoomId: input.chatRoomId,
        buyerNickname: input.buyerNickname,
        sellerNickname: input.sellerNickname,
    });

    if (!requested.ok) {
        return { ok: false, message: requested.message };
    }

    const created = await createPurchaseSystemMessage({
        chatRoomId: input.chatRoomId,
        purchaseId: requested.result.tradeId,
        systemCode: CHAT_PURCHASE_SYSTEM_CODE.PURCHASE_REQUEST,
        productTitle: input.productTitle,
    });

    if (created.ok && !created.systemMessageFailed) {
        return {
            ...created,
            notice: requested.result.message || "구매신청을 채팅으로 전달했습니다.",
        };
    }

    return created;
}

// 판매 수락 성공 뒤에 PAYMENT_REQUEST 카드를 남긴다.
export async function acceptChatPurchase(input: {
    chatRoomId: string;
    purchaseId: string;
    addressId: string;
}): Promise<ChatPurchaseFlowResult> {
    const accepted = await acceptOrderTrade({
        tradeId: input.purchaseId,
        addressId: input.addressId,
    });

    if (!accepted.ok) {
        return { ok: false, message: accepted.message, purchaseId: input.purchaseId };
    }

    const created = await createPurchaseSystemMessage({
        chatRoomId: input.chatRoomId,
        purchaseId: accepted.result.tradeId,
        systemCode: CHAT_PURCHASE_SYSTEM_CODE.PAYMENT_REQUEST,
    });

    if (created.ok && !created.systemMessageFailed) {
        return {
            ...created,
            notice: accepted.result.message || "판매를 승인했어요.",
        };
    }

    return created;
}

// 판매 거절 성공 뒤에 PURCHASE_REJECTED 카드를 남긴다.
export async function rejectChatPurchase(input: {
    chatRoomId: string;
    purchaseId: string;
}): Promise<ChatPurchaseFlowResult> {
    const rejected = await rejectOrderTrade(input.purchaseId);

    if (!rejected.ok) {
        return { ok: false, message: rejected.message, purchaseId: input.purchaseId };
    }

    const created = await createPurchaseSystemMessage({
        chatRoomId: input.chatRoomId,
        purchaseId: rejected.result.tradeId,
        systemCode: CHAT_PURCHASE_SYSTEM_CODE.PURCHASE_REJECTED,
    });

    if (created.ok && !created.systemMessageFailed) {
        return {
            ...created,
            notice:
                rejected.result.message || "구매 신청을 거절했어요. 상품은 판매중으로 유지됩니다.",
        };
    }

    return created;
}
