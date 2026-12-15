export const REFUND_STATUS = {
    READY: "READY",
    PROCESSING: "PROCESSING",
    SUCCEEDED: "SUCCEEDED",
    FAILED: "FAILED",
} as const;

export type RefundStatus = (typeof REFUND_STATUS)[keyof typeof REFUND_STATUS];

export type RefundLookupState = "pending" | "not_found" | "found" | "error";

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
    failedRefundUuid?: string;
    submitted?: boolean;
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

// 화면 환불 요청은 플래그가 true일 때만 연다. 운영 기본값은 꺼 둔다.
export function isPaymentRefundRequestEnabled(): boolean {
    return process.env.NEXT_PUBLIC_PAYMENT_REFUND_ENABLED === "true";
}

export function canRequestPaymentRefund(input: {
    tab: string;
    paymentUuid?: string;
    paymentStatusCode?: string;
    tradePaymentStatus?: string;
    refundLookup: RefundLookupState;
    refundStatus?: string;
}): boolean {
    if (input.tab !== "buy" || !input.paymentUuid?.trim()) {
        return false;
    }

    if (input.tradePaymentStatus === "REFUNDED" || input.paymentStatusCode === "REFUNDED") {
        return false;
    }

    // 결제 원장이 SUCCEEDED일 때만 신규 환불을 받는다. 결제 서비스는 거래 단계를 아직 검증하지 않는다.
    if (input.paymentStatusCode !== "SUCCEEDED") {
        return false;
    }

    // 조회 전·조회 오류는 환불 이력 없음과 구분한다. 404 또는 재시도 가능한 FAILED만 연다.
    if (input.refundLookup === "not_found") {
        return true;
    }

    return input.refundLookup === "found" && input.refundStatus === REFUND_STATUS.FAILED;
}

export function canRetryReadyRefund(input: {
    paymentUuid?: string;
    refundLookup: RefundLookupState;
    refundStatus?: string;
}): boolean {
    if (!input.paymentUuid?.trim() || input.refundLookup !== "found") {
        return false;
    }

    if (input.refundStatus !== REFUND_STATUS.READY) {
        return false;
    }

    const attempt = readRefundAttempt(input.paymentUuid);

    return Boolean(attempt?.idempotencyKey && attempt.reason);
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
                failedRefundUuid?: unknown;
                submitted?: unknown;
            };
            const idempotencyKey =
                typeof parsed.idempotencyKey === "string" ? parsed.idempotencyKey.trim() : "";

            if (idempotencyKey === "") {
                return null;
            }

            const reason = typeof parsed.reason === "string" ? parsed.reason.trim() : "";
            const failedRefundUuid =
                typeof parsed.failedRefundUuid === "string" ? parsed.failedRefundUuid.trim() : "";

            return {
                idempotencyKey,
                reason: reason === "" ? undefined : reason,
                failedRefundUuid: failedRefundUuid === "" ? undefined : failedRefundUuid,
                submitted: parsed.submitted === true,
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
                failedRefundUuid: attempt.failedRefundUuid?.trim() || undefined,
                submitted: attempt.submitted === true,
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
        if (!existing.submitted && !existing.reason && reason) {
            saveRefundAttempt(paymentUuid, {
                ...existing,
                reason,
            });
        }

        return existing.idempotencyKey;
    }

    const idempotencyKey = createIdempotencyKey();
    saveRefundAttempt(paymentUuid, { idempotencyKey, reason });
    return idempotencyKey;
}

export function markRefundAttemptSubmitted(paymentUuid: string, reason: string): RefundAttempt {
    const existing = readRefundAttempt(paymentUuid);
    const idempotencyKey = existing?.idempotencyKey ?? createIdempotencyKey();
    const frozenReason = existing?.submitted && existing.reason ? existing.reason : reason.trim();
    const attempt: RefundAttempt = {
        idempotencyKey,
        reason: frozenReason === "" ? undefined : frozenReason,
        failedRefundUuid: existing?.failedRefundUuid,
        submitted: true,
    };

    saveRefundAttempt(paymentUuid, attempt);
    return attempt;
}

// 전송된 시도는 저장된 사유를 유지한다. FAILED 재요청은 전송 전에만 새 사유를 받는다.
export function resolveRefundRequestReason(input: {
    paymentUuid: string;
    refundStatus?: string;
    submittedReason: string;
}): string {
    const stored = readRefundAttempt(input.paymentUuid);
    const submitted = input.submittedReason.trim();

    if (stored?.submitted && stored.reason) {
        return stored.reason;
    }

    if (input.refundStatus === REFUND_STATUS.READY && stored?.reason) {
        return stored.reason;
    }

    if (input.refundStatus === REFUND_STATUS.FAILED) {
        return submitted;
    }

    return stored?.reason ?? submitted;
}

export function isRefundReasonLocked(paymentUuid: string, refundStatus?: string): boolean {
    const stored = readRefundAttempt(paymentUuid);

    if (stored?.submitted) {
        return true;
    }

    if (refundStatus === REFUND_STATUS.READY) {
        return Boolean(stored?.reason);
    }

    if (refundStatus === REFUND_STATUS.FAILED) {
        return false;
    }

    return Boolean(stored?.reason);
}

export function replaceRefundIdempotencyKey(paymentUuid: string, reason?: string): string {
    const idempotencyKey = createIdempotencyKey();
    saveRefundAttempt(paymentUuid, { idempotencyKey, reason, submitted: false });
    return idempotencyKey;
}

// 실패한 refundUuid마다 키를 한 번만 바꾼다. READY 복구는 최초 키를 유지한다.
export function replaceRefundIdempotencyKeyIfFailed(
    paymentUuid: string,
    refundStatus: string,
    refundUuid: string,
): string | undefined {
    if (refundStatus !== REFUND_STATUS.FAILED) {
        return undefined;
    }

    const trimmedRefundUuid = refundUuid.trim();
    const existing = readRefundAttempt(paymentUuid);

    if (existing?.failedRefundUuid === trimmedRefundUuid && existing.idempotencyKey) {
        return existing.idempotencyKey;
    }

    const idempotencyKey = createIdempotencyKey();
    saveRefundAttempt(paymentUuid, {
        idempotencyKey,
        failedRefundUuid: trimmedRefundUuid,
        submitted: false,
    });
    return idempotencyKey;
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
