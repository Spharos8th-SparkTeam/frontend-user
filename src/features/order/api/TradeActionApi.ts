"use server";

import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import {
    acceptTrade,
    cancelTrade,
    confirmTrade,
    fetchCancelReasons,
    fetchTradeDetail,
    fetchTradeShipment,
    registerTradeShipment,
    rejectTrade,
    requestTrade,
    type CancelReason,
    type ShipmentDetail,
    type TradeActionResult,
} from "@/features/order/api/TradeApi";
import { ORDER_TAB } from "@/features/order/model/Order";

const SHIPMENT_NOT_FOUND_MESSAGE = "배송 정보를 찾을 수 없습니다";

export type TradeActionApiResult =
    { ok: true; result: TradeActionResult } | { ok: false; message: string; expired: boolean };

export type CancelReasonListResult =
    { ok: true; reasons: CancelReason[] } | { ok: false; message: string; expired: boolean };

export type ShipmentLookupResult =
    | { ok: true; shipment: ShipmentDetail | null }
    | { ok: false; message: string; expired: boolean };

export type ShipmentRegisterResult =
    { ok: true; shipment: ShipmentDetail } | { ok: false; message: string; expired: boolean };

export type TradeSnapshotResult =
    | { ok: true; productTitle: string; productPrice: number }
    | { ok: false; message: string; expired: boolean };

async function runTradeAction(
    action: () => Promise<TradeActionResult>,
): Promise<TradeActionApiResult> {
    try {
        return {
            ok: true,
            result: await action(),
        };
    } catch (error) {
        const message =
            error instanceof Error && error.message.trim() !== ""
                ? error.message.trim()
                : "거래 처리에 실패했습니다.";

        return {
            ok: false,
            message,
            expired: message === AUTH_SESSION_EXPIRED_MESSAGE,
        };
    }
}

export async function getCancelReasons(): Promise<CancelReasonListResult> {
    try {
        return {
            ok: true,
            reasons: await fetchCancelReasons(),
        };
    } catch (error) {
        const message =
            error instanceof Error && error.message.trim() !== ""
                ? error.message.trim()
                : "취소 사유를 불러오지 못했습니다.";

        return {
            ok: false,
            message,
            expired: message === AUTH_SESSION_EXPIRED_MESSAGE,
        };
    }
}

export async function getOrderShipment(tradeId: string): Promise<ShipmentLookupResult> {
    try {
        return {
            ok: true,
            shipment: await fetchTradeShipment(tradeId),
        };
    } catch (error) {
        const message =
            error instanceof Error && error.message.trim() !== ""
                ? error.message.trim()
                : "배송 정보를 불러오지 못했습니다.";

        if (message === SHIPMENT_NOT_FOUND_MESSAGE) {
            return {
                ok: true,
                shipment: null,
            };
        }

        return {
            ok: false,
            message,
            expired: message === AUTH_SESSION_EXPIRED_MESSAGE,
        };
    }
}

export async function registerOrderShipment(input: {
    tradeId: string;
    courierName: string;
    trackingNumber: string;
}): Promise<ShipmentRegisterResult> {
    try {
        return {
            ok: true,
            shipment: await registerTradeShipment(input.tradeId, {
                courierName: input.courierName,
                trackingNumber: input.trackingNumber,
            }),
        };
    } catch (error) {
        const message =
            error instanceof Error && error.message.trim() !== ""
                ? error.message.trim()
                : "운송장을 등록하지 못했습니다.";

        return {
            ok: false,
            message,
            expired: message === AUTH_SESSION_EXPIRED_MESSAGE,
        };
    }
}

export async function confirmOrderTrade(tradeId: string): Promise<TradeActionApiResult> {
    return runTradeAction(() => confirmTrade(tradeId));
}

// 판매 승인 창: 목록 API는 REQUESTED를 빼므로 거래 상세의 신청 시점 스냅샷을 읽는다.
export async function getOrderTradeSnapshot(tradeId: string): Promise<TradeSnapshotResult> {
    try {
        const order = await fetchTradeDetail(tradeId, ORDER_TAB.SALE);

        return {
            ok: true,
            productTitle: order.productTitle,
            productPrice: order.price,
        };
    } catch (error) {
        const message =
            error instanceof Error && error.message.trim() !== ""
                ? error.message.trim()
                : "거래 금액을 불러오지 못했습니다.";

        return {
            ok: false,
            message,
            expired: message === AUTH_SESSION_EXPIRED_MESSAGE,
        };
    }
}

export async function requestOrderTrade(input: {
    productId: string;
    chatRoomId: string;
    buyerNickname: string;
    sellerNickname: string;
}): Promise<TradeActionApiResult> {
    return runTradeAction(() => requestTrade(input));
}

export async function acceptOrderTrade(input: {
    tradeId: string;
    addressId: string;
}): Promise<TradeActionApiResult> {
    return runTradeAction(() => acceptTrade(input.tradeId, input.addressId));
}

export async function rejectOrderTrade(tradeId: string): Promise<TradeActionApiResult> {
    return runTradeAction(() => rejectTrade(tradeId));
}

export async function cancelOrderTrade(input: {
    tradeId: string;
    cancelReasonCode: string;
    cancelDetail?: string;
}): Promise<TradeActionApiResult> {
    return runTradeAction(() =>
        cancelTrade(input.tradeId, {
            cancelReasonCode: input.cancelReasonCode,
            cancelDetail: input.cancelDetail,
        }),
    );
}
