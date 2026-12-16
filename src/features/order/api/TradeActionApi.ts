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
    saveTradeBuyerAddress,
    type CancelReason,
    type ShipmentDetail,
    type TradeActionResult,
} from "@/features/order/api/TradeApi";
import { listShippingAddresses } from "@/features/address/api/ShippingAddressApi";
import type { ShippingAddress } from "@/features/address/model/ShippingAddress";
import { ORDER_TAB, type Order } from "@/features/order/model/Order";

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

export async function acceptOrderTrade(input: {
    tradeId: string;
    addressId: string;
}): Promise<TradeActionApiResult> {
    return runTradeAction(() => acceptTrade(input.tradeId, input.addressId));
}

export async function rejectOrderTrade(tradeId: string): Promise<TradeActionApiResult> {
    return runTradeAction(() => rejectTrade(tradeId));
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

const BUYER_ADDRESS_MISMATCH_MESSAGE =
    "거래에 저장된 배송지가 선택한 배송지와 달라요. 저장된 배송지를 확인한 뒤 다시 결제해 주세요.";

function hasStoredBuyerAddress(address: string | undefined): boolean {
    const trimmed = address?.trim() ?? "";

    return trimmed !== "" && trimmed !== "-";
}

function isBuyerAddressNotUpdatable(message: string): boolean {
    return (
        message.includes("현재 단계에서는 구매자 배송지를 저장할 수 없습니다") ||
        message.includes("TRADE_BUYER_ADDRESS_NOT_UPDATABLE")
    );
}

function storedBuyerAddressResult(
    order: Order,
    selected: ShippingAddress,
): BuyerShippingSaveResult | null {
    if (!hasStoredBuyerAddress(order.shippingAddress)) {
        return null;
    }

    return matchesSelectedBuyerAddress(order, selected)
        ? { ok: true }
        : buyerAddressMismatchResult();
}

function normalizeAddressPart(value: string | undefined): string {
    return value?.trim().replace(/\s+/g, " ") ?? "";
}

function sameIfStored(stored: string | undefined, selected: string): boolean {
    const left = normalizeAddressPart(stored);

    if (left === "") {
        return true;
    }

    return left === normalizeAddressPart(selected);
}

function matchesSelectedBuyerAddress(order: Order, selected: ShippingAddress): boolean {
    if (order.shippingAddressLine) {
        return (
            sameIfStored(order.shippingRecipientName, selected.recipientName) &&
            sameIfStored(order.shippingPhoneNumber, selected.phoneNumber) &&
            sameIfStored(order.shippingAddressLine, selected.addressLine) &&
            sameIfStored(order.shippingAddressDetail, selected.addressDetail) &&
            sameIfStored(order.shippingCity, selected.city) &&
            sameIfStored(order.shippingAdminArea, selected.adminArea) &&
            sameIfStored(order.shippingCountry, selected.country) &&
            sameIfStored(order.shippingPostcode, selected.postcode)
        );
    }

    const stored = normalizeAddressPart(order.shippingAddress);
    const detail = normalizeAddressPart(selected.addressDetail);
    const postcode = normalizeAddressPart(selected.postcode);

    return (
        stored.includes(normalizeAddressPart(selected.addressLine)) &&
        (detail === "" || stored.includes(detail)) &&
        (postcode === "" || stored.includes(postcode))
    );
}

function buyerAddressMismatchResult(): BuyerShippingSaveResult {
    return {
        ok: false,
        message: BUYER_ADDRESS_MISMATCH_MESSAGE,
        expired: false,
        addressMismatch: true,
    };
}

export type BuyerShippingSaveResult =
    { ok: true } | { ok: false; message: string; expired: boolean; addressMismatch?: boolean };

// 결제 전: 저장된 주소가 선택과 같으면 그대로 쓰고, 다르면 결제를 멈춘다. 없으면 선택한 주소록 값을 저장한 뒤 일치를 확인한다.
export async function saveOrderBuyerShippingAddress(input: {
    tradeId: string;
    addressId: string;
    memberId: string;
}): Promise<BuyerShippingSaveResult> {
    try {
        const current = await fetchTradeDetail(input.tradeId, ORDER_TAB.BUY);
        const addressResult = await listShippingAddresses(input.memberId);

        if (!addressResult.ok) {
            return {
                ok: false,
                message: addressResult.message,
                expired:
                    addressResult.reason === "expired" ||
                    addressResult.reason === "unauthorized" ||
                    addressResult.message === AUTH_SESSION_EXPIRED_MESSAGE,
            };
        }

        const selected = addressResult.data.addresses.find(
            (address) => address.id === input.addressId,
        );

        if (!selected) {
            return {
                ok: false,
                message: "선택한 배송지를 찾을 수 없어요. 배송지를 다시 골라 주세요.",
                expired: false,
            };
        }

        const storedResult = storedBuyerAddressResult(current, selected);

        if (storedResult) {
            return storedResult;
        }

        // Checkout이 연결된 뒤에는 배송지 POST가 4910으로 거절된다. 저장 호출 전에 멈춘다.
        if (current.paymentUuid) {
            return {
                ok: false,
                message: "결제가 연결된 거래는 저장된 구매자 배송지로만 결제할 수 있어요.",
                expired: false,
            };
        }

        try {
            await saveTradeBuyerAddress(input.tradeId, selected.id);
        } catch (error) {
            const failMessage =
                error instanceof Error && error.message.trim() !== "" ? error.message.trim() : "";
            const confirmedAfterFail = await fetchTradeDetail(input.tradeId, ORDER_TAB.BUY);
            const confirmedResult = storedBuyerAddressResult(confirmedAfterFail, selected);

            if (confirmedResult) {
                return confirmedResult;
            }

            if (isBuyerAddressNotUpdatable(failMessage) || confirmedAfterFail.paymentUuid) {
                return {
                    ok: false,
                    message: "결제가 연결된 거래는 저장된 구매자 배송지로만 결제할 수 있어요.",
                    expired: false,
                };
            }

            throw error;
        }

        const confirmed = await fetchTradeDetail(input.tradeId, ORDER_TAB.BUY);

        if (!hasStoredBuyerAddress(confirmed.shippingAddress)) {
            return {
                ok: false,
                message: "거래에 저장된 구매자 배송지를 확인하지 못했어요.",
                expired: false,
            };
        }

        if (!matchesSelectedBuyerAddress(confirmed, selected)) {
            return buyerAddressMismatchResult();
        }

        return { ok: true };
    } catch (error) {
        const message =
            error instanceof Error && error.message.trim() !== ""
                ? error.message.trim()
                : "구매자 배송지를 거래에 저장하지 못했습니다.";

        return {
            ok: false,
            message,
            expired: message === AUTH_SESSION_EXPIRED_MESSAGE,
        };
    }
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
