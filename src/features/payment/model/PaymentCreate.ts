import type { PaymentMethod } from "@/features/payment/model/PaymentCheckout";
import { PAYMENT_METHOD } from "@/features/payment/model/PaymentCheckout";

export const PAYMENT_TERMS_CODE = "PAYMENT";
export const PAYMENT_TERMS_VERSION = "2026-01";

const IDEMPOTENCY_KEY_PREFIX = "respark-payment-idempotency";

export type PaymentAttempt = {
    idempotencyKey: string;
    paymentUuid?: string;
};

// 시드·테스트 trade UUID(eeeeeeee-… 등)는 RFC version/variant가 아닐 수 있어 형식만 본다.
export function isPaymentTradeUuid(value: string | undefined): boolean {
    if (!value) {
        return false;
    }

    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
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

function createIdempotencyKey(): string {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
        return crypto.randomUUID();
    }

    return `pay-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function parseStoredAttempt(raw: string): PaymentAttempt | null {
    const trimmed = raw.trim();

    if (trimmed === "") {
        return null;
    }

    if (trimmed.startsWith("{")) {
        try {
            const parsed = JSON.parse(trimmed) as {
                idempotencyKey?: unknown;
                paymentUuid?: unknown;
            };
            const idempotencyKey =
                typeof parsed.idempotencyKey === "string" ? parsed.idempotencyKey.trim() : "";

            if (idempotencyKey === "") {
                return null;
            }

            const paymentUuid =
                typeof parsed.paymentUuid === "string" ? parsed.paymentUuid.trim() : "";

            return {
                idempotencyKey,
                paymentUuid: paymentUuid === "" ? undefined : paymentUuid,
            };
        } catch {
            return null;
        }
    }

    return { idempotencyKey: trimmed };
}

export function readPaymentAttempt(tradeUuid: string): PaymentAttempt | null {
    if (typeof window === "undefined") {
        return null;
    }

    try {
        const value = window.sessionStorage.getItem(idempotencyStorageKey(tradeUuid));

        return value ? parseStoredAttempt(value) : null;
    } catch {
        return null;
    }
}

export function readPaymentIdempotencyKey(tradeUuid: string): string | undefined {
    return readPaymentAttempt(tradeUuid)?.idempotencyKey;
}

export function savePaymentAttempt(tradeUuid: string, attempt: PaymentAttempt): void {
    if (typeof window === "undefined") {
        return;
    }

    try {
        window.sessionStorage.setItem(
            idempotencyStorageKey(tradeUuid),
            JSON.stringify({
                idempotencyKey: attempt.idempotencyKey.trim(),
                paymentUuid: attempt.paymentUuid?.trim() || undefined,
            }),
        );
    } catch {
        // 멱등 키 저장 실패는 현재 탭의 재시도를 막지 않는다.
    }
}

export function savePaymentIdempotencyKey(tradeUuid: string, idempotencyKey: string): void {
    const current = readPaymentAttempt(tradeUuid);

    savePaymentAttempt(tradeUuid, {
        idempotencyKey,
        paymentUuid: current?.paymentUuid,
    });
}

export function savePaymentAttemptUuid(tradeUuid: string, paymentUuid: string): void {
    const current = readPaymentAttempt(tradeUuid);

    if (!current) {
        return;
    }

    savePaymentAttempt(tradeUuid, {
        idempotencyKey: current.idempotencyKey,
        paymentUuid,
    });
}

// 최초 요청 전에 키를 만들어 보관한다. 네트워크 오류 재시도는 같은 키를 쓴다.
export function ensurePaymentIdempotencyKey(tradeUuid: string): string {
    const existing = readPaymentIdempotencyKey(tradeUuid);

    if (existing) {
        return existing;
    }

    const idempotencyKey = createIdempotencyKey();
    savePaymentIdempotencyKey(tradeUuid, idempotencyKey);
    return idempotencyKey;
}

export function replacePaymentIdempotencyKey(tradeUuid: string): string {
    const idempotencyKey = createIdempotencyKey();
    savePaymentAttempt(tradeUuid, { idempotencyKey });
    return idempotencyKey;
}

// 실패한 요청의 키가 아직 현재 시도와 같을 때만 새 키를 발급한다. 늦게 온 응답이 새 시도를 덮지 않게 한다.
export function replacePaymentIdempotencyKeyIfCurrent(
    tradeUuid: string,
    failedKey: string,
): string | undefined {
    const current = readPaymentAttempt(tradeUuid);
    const expected = failedKey.trim();

    if (!current || expected === "" || current.idempotencyKey !== expected) {
        return undefined;
    }

    return replacePaymentIdempotencyKey(tradeUuid);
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

// 조회·취소한 결제가 현재 저장된 시도와 같을 때만 키를 지운다. 새 결제 키를 남긴다.
export function clearPaymentIdempotencyKeyIfCurrent(tradeUuid: string, paymentUuid: string): void {
    const attempt = readPaymentAttempt(tradeUuid);
    const currentPaymentUuid = attempt?.paymentUuid?.trim() ?? "";
    const viewedPaymentUuid = paymentUuid.trim();

    if (currentPaymentUuid === "" || viewedPaymentUuid === "") {
        return;
    }

    if (currentPaymentUuid !== viewedPaymentUuid) {
        return;
    }

    clearPaymentIdempotencyKey(tradeUuid);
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

export function isOpenPaymentStatus(status: string): boolean {
    return status === "READY" || status === "PROCESSING";
}

export function isTerminalPaymentStatus(status: string): boolean {
    return (
        status === "SUCCEEDED" ||
        status === "FAILED" ||
        status === "CANCELED" ||
        status === "CANCELLED" ||
        status === "REFUNDED"
    );
}
