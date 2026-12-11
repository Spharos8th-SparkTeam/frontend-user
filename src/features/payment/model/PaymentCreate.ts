import type { PaymentMethod } from "@/features/payment/model/PaymentCheckout";
import { PAYMENT_METHOD } from "@/features/payment/model/PaymentCheckout";

export const PAYMENT_TERMS_CODE = "PAYMENT";
export const PAYMENT_TERMS_VERSION = "2026-01";

const IDEMPOTENCY_KEY_PREFIX = "respark-payment-idempotency";

// 시드·테스트 trade UUID(eeeeeeee-… 등)는 RFC version/variant가 아닐 수 있어 형식만 본다.
export function isPaymentTradeUuid(value: string | undefined): boolean {
    if (!value) {
        return false;
    }

    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        value.trim(),
    );
}

export function toPaymentApiMethodCode(
    method: PaymentMethod,
): "CARD" | "MOBILE" | "PAYPAL" | "APPLE_PAY" | "GOOGLE_PAY" {
    switch (method) {
        case PAYMENT_METHOD.MOBILE:
            return "MOBILE";
        case PAYMENT_METHOD.PAYPAL:
            return "PAYPAL";
        case PAYMENT_METHOD.APPLE_PAY:
            return "APPLE_PAY";
        case PAYMENT_METHOD.GOOGLE_PAY:
            return "GOOGLE_PAY";
        case PAYMENT_METHOD.CARD:
        default:
            return "CARD";
    }
}

function idempotencyStorageKey(tradeUuid: string): string {
    return `${IDEMPOTENCY_KEY_PREFIX}:${tradeUuid.trim()}`;
}

export function readPaymentIdempotencyKey(tradeUuid: string): string | undefined {
    if (typeof window === "undefined") {
        return undefined;
    }

    try {
        const value = window.sessionStorage.getItem(idempotencyStorageKey(tradeUuid));

        return value?.trim() || undefined;
    } catch {
        return undefined;
    }
}

export function savePaymentIdempotencyKey(tradeUuid: string, idempotencyKey: string): void {
    if (typeof window === "undefined") {
        return;
    }

    try {
        window.sessionStorage.setItem(idempotencyStorageKey(tradeUuid), idempotencyKey.trim());
    } catch {
        // 멱등 키 저장 실패는 결제 요청을 막지 않는다.
    }
}

export function clearPaymentIdempotencyKey(tradeUuid: string): void {
    if (typeof window === "undefined") {
        return;
    }

    try {
        window.sessionStorage.removeItem(idempotencyStorageKey(tradeUuid));
    } catch {
        // ignore
    }
}

export function getPaymentSuccessHref(paymentUuid?: string): string {
    if (!paymentUuid?.trim()) {
        return "/payments/success";
    }

    return `/payments/success?paymentUuid=${encodeURIComponent(paymentUuid.trim())}`;
}

export function getPaymentCancelHref(paymentUuid?: string): string {
    if (!paymentUuid?.trim()) {
        return "/payments/cancel";
    }

    return `/payments/cancel?paymentUuid=${encodeURIComponent(paymentUuid.trim())}`;
}
