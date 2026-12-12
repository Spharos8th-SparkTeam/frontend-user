"use server";

import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { fetchTradeCounts } from "@/features/order/api/TradeApi";
import type { MyPageSummaryResult } from "@/features/mypage/model/MyPageSummary";

// GET /api/v1/orders/counts. 목록과 같이 결제 완료 이후 거래만 센다.
export async function getMyPageSummary(): Promise<MyPageSummaryResult> {
    try {
        return {
            ok: true,
            summary: await fetchTradeCounts(),
        };
    } catch (error) {
        const message =
            error instanceof Error && error.message.trim() !== ""
                ? error.message.trim()
                : "구매·판매 건수를 불러오지 못했어요.";

        return {
            ok: false,
            message,
            expired: message === AUTH_SESSION_EXPIRED_MESSAGE,
        };
    }
}
