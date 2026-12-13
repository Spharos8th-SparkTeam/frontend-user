export const REFUND_STATUS = {
    READY: "READY",
    PROCESSING: "PROCESSING",
    SUCCEEDED: "SUCCEEDED",
    FAILED: "FAILED",
} as const;

export type RefundStatus = (typeof REFUND_STATUS)[keyof typeof REFUND_STATUS];

export const REFUND_REASON_MAX_LENGTH = 500;

const REFUND_STATUS_LABEL: Record<string, string> = {
    READY: "환불 준비",
    PROCESSING: "환불 진행 중",
    SUCCEEDED: "환불 완료",
    FAILED: "환불 실패",
};

const IDEMPOTENCY_KEY_PREFIX = "respark-refund-idempotency";

export type RefundDetail = {
    refundUuid: string;
    paymentUuid: string;
    refundAmount: number;
    currencyCode: string;
    refundStatus: string;
    refundStatusLabel: string;
    reason: string;
    requestedAt?: string;
    refundedAt?: string;
};

export type RefundAttempt = {
    idempotencyKey: string;
    reason?: string;
};

export function toRefundStatusLabel(status: string): string {
    return REFUND_STATUS_LABEL[status] ?? status;
}

export function isOpenRefundStatus(status: string): boolean {
    return status === REFUND_STATUS.READY || status === REFUND_STATUS.PROCESSING;
}

// READY·PROCESSING·SUCCEEDED는 새 환불을 막고, FAILED만 재요청을 허용한다.
export function isBlockingRefundStatus(status: string): boolean {
    return status !== "" && status !== REFUND_STATUS.FAILED;
}

export function canRequestPaymentRefund(input: {
    tab: string;
    paymentUuid?: string;
    paymentStatusCode?: string;
    refundStatus?: string;
}): boolean {
    if (input.tab !== "buy" || !input.paymentUuid?.trim()) {
        return false;
    }

    // 결제 원장이 SUCCEEDED일 때만 신규 환불을 받는다. 구매 상태 검증은 후속이다.
    if (input.paymentStatusCode !== "SUCCEEDED") {
        return false;
    }

    if (!input.refundStatus) {
        return true;
    }

    return input.refundStatus === REFUND_STATUS.FAILED;
}

function idempotencyStorageKey(paymentUuid: string): string {
    return `${IDEMPOTENCY_KEY_PREFIX}:${paymentUuid.trim()}`;
}

function createIdempotencyKey(): string {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
        return crypto.randomUUID();
    }

    return `refund-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function parseStoredAttempt(raw: string): RefundAttempt | null {
    const trimmed = raw.trim();

    if (trimmed === "") {
        return null;
    }

    if (trimmed.startsWith("{")) {
        try {
            const parsed = JSON.parse(trimmed) as {
                idempotencyKey?: unknown;
                reason?: unknown;
            };
            const idempotencyKey =
                typeof parsed.idempotencyKey === "string" ? parsed.idempotencyKey.trim() : "";

            if (idempotencyKey === "") {
                return null;
            }

            const reason = typeof parsed.reason === "string" ? parsed.reason.trim() : "";

            return {
                idempotencyKey,
                reason: reason === "" ? undefined : reason,
            };
        } catch {
            return null;
        }
    }

    return { idempotencyKey: trimmed };
}

export function readRefundAttempt(paymentUuid: string): RefundAttempt | null {
    if (typeof window === "undefined") {
        return null;
    }

    try {
        const value = window.sessionStorage.getItem(idempotencyStorageKey(paymentUuid));

        return value ? parseStoredAttempt(value) : null;
    } catch {
        return null;
    }
}

export function saveRefundAttempt(paymentUuid: string, attempt: RefundAttempt): void {
    if (typeof window === "undefined") {
        return;
    }

    try {
        window.sessionStorage.setItem(
            idempotencyStorageKey(paymentUuid),
            JSON.stringify({
                idempotencyKey: attempt.idempotencyKey.trim(),
                reason: attempt.reason?.trim() || undefined,
            }),
        );
    } catch {
        // 멱등 키 저장 실패는 현재 탭의 재시도를 막지 않는다.
    }
}

// 최초 요청 전에 키를 만들어 보관한다. 네트워크 오류 재시도는 같은 키와 같은 사유를 쓴다.
export function ensureRefundIdempotencyKey(paymentUuid: string, reason?: string): string {
    const existing = readRefundAttempt(paymentUuid);

    if (existing) {
        // 같은 키에 사유를 덮어쓰면 백엔드가 IDEMPOTENCY_KEY_CONFLICT를 낸다.
        if (!existing.reason && reason) {
            saveRefundAttempt(paymentUuid, {
                idempotencyKey: existing.idempotencyKey,
                reason,
            });
        }

        return existing.idempotencyKey;
    }

    const idempotencyKey = createIdempotencyKey();
    saveRefundAttempt(paymentUuid, { idempotencyKey, reason });
    return idempotencyKey;
}

// FAILED가 아니면 이전 시도의 사유를 유지한다. 새 사유는 FAILED 재요청에만 쓴다.
export function resolveRefundRequestReason(input: {
    paymentUuid: string;
    refundStatus?: string;
    submittedReason: string;
}): string {
    const submitted = input.submittedReason.trim();

    if (input.refundStatus === REFUND_STATUS.FAILED) {
        return submitted;
    }

    return readRefundAttempt(input.paymentUuid)?.reason ?? submitted;
}

export function isRefundReasonLocked(paymentUuid: string, refundStatus?: string): boolean {
    if (refundStatus === REFUND_STATUS.FAILED) {
        return false;
    }

    return Boolean(readRefundAttempt(paymentUuid)?.reason);
}

export function replaceRefundIdempotencyKey(paymentUuid: string, reason?: string): string {
    const idempotencyKey = createIdempotencyKey();
    saveRefundAttempt(paymentUuid, { idempotencyKey, reason });
    return idempotencyKey;
}

// 실패한 환불만 새 키로 재시도한다. READY 24시간 경과 같은 불확실 상태에서는 키를 바꾸지 않는다.
export function replaceRefundIdempotencyKeyIfFailed(
    paymentUuid: string,
    refundStatus: string,
): string | undefined {
    if (refundStatus !== REFUND_STATUS.FAILED) {
        return undefined;
    }

    return replaceRefundIdempotencyKey(paymentUuid);
}

export function clearRefundIdempotencyKey(paymentUuid: string): void {
    if (typeof window === "undefined") {
        return;
    }

    try {
        window.sessionStorage.removeItem(idempotencyStorageKey(paymentUuid));
    } catch {
        // ignore
    }
}
