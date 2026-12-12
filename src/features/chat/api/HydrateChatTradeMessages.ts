"use server";

import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import {
    applyChatTradeSnapshots,
    collectChatTradeIds,
    type ChatTradeSnapshot,
} from "@/features/chat/model/ChatTrade";
import type { ChatMessage, ChatRoom } from "@/features/chat/model/Chat";
import { fetchTradeChatSnapshot } from "@/features/order/api/TradeApi";

export type HydrateChatTradeMessagesResult =
    | {
          ok: true;
          messages: ChatMessage[];
          snapshots: Record<string, ChatTradeSnapshot>;
      }
    | { ok: false; message: string; expired: boolean };

// 채팅 시스템 카드의 purchaseId로 거래 현재 단계를 읽어 승인·결제 버튼을 가른다.
export async function hydrateChatTradeMessages(
    messages: ChatMessage[],
    room?: Pick<ChatRoom, "productId" | "productTitle" | "productImageUrl" | "productPrice">,
): Promise<HydrateChatTradeMessagesResult> {
    const tradeIds = collectChatTradeIds(messages);
    const snapshots: Record<string, ChatTradeSnapshot> = {};

    try {
        const loaded = await Promise.all(
            tradeIds.map(async (tradeId) => {
                try {
                    return await fetchTradeChatSnapshot(tradeId);
                } catch (error) {
                    const message = error instanceof Error ? error.message.trim() : "";

                    if (message === AUTH_SESSION_EXPIRED_MESSAGE) {
                        throw error;
                    }

                    // 상태 조회 실패 시 해당 카드 버튼만 숨기고 대화는 유지한다.
                    return null;
                }
            }),
        );

        for (const snapshot of loaded) {
            if (snapshot) {
                snapshots[snapshot.tradeId] = snapshot;
            }
        }

        return {
            ok: true,
            messages: applyChatTradeSnapshots(messages, snapshots, room),
            snapshots,
        };
    } catch (error) {
        const message =
            error instanceof Error && error.message.trim() !== ""
                ? error.message.trim()
                : "거래 상태를 불러오지 못했어요.";

        return {
            ok: false,
            message,
            expired: message === AUTH_SESSION_EXPIRED_MESSAGE,
        };
    }
}
