"use server";

// 결제 서비스는 브라우저 CORS를 열지 않는다. 서버 액션으로만 호출한다.
// GET /api/v1/payments/{paymentUuid} — 구매자 본인 결제 상세.
// POST/GET /api/v1/payments/{paymentUuid}/refund — 전액 환불 요청과 최근 환불 조회.
// 인증은 Gateway에 Access Token만 전달한다. FE는 내부 토큰을 발급하지 않으며,
// 비서명 JWT의 회원 UUID를 요청 신원으로 쓰지 않는다. Gateway가 토큰을 검증한 뒤
// X-Member-UUID·X-Internal-Token을 붙인다.
import {
    clearAuthSession,
    readAuthAccessToken,
    readAuthMemberSession,
} from "@/features/auth/api/AuthSessionCookie";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import {
    REFUND_REASON_MAX_LENGTH,
    toRefundStatusLabel,
    type RefundDetail,
} from "@/features/payment/model/PaymentRefund";

const PAYMENT_API_TIMEOUT_MS = 60_000;
const PAYMENT_API_PATH = "/api/v1/payments";

const PAYMENT_STATUS_LABEL: Record<string, string> = {
    READY: "결제 준비",
    PROCESSING: "결제 진행 중",
    SUCCEEDED: "결제 완료",
    FAILED: "결제 실패",
    CANCELED: "결제 취소",
    CANCELLED: "결제 취소",
    REFUNDED: "환불 완료",
};

const PAYMENT_METHOD_LABEL: Record<string, string> = {
    CARD: "카드",
    MOBILE: "휴대폰 결제",
    PAYPAL: "PayPal",
    APPLE_PAY: "Apple Pay",
    GOOGLE_PAY: "Google Pay",
};

export type PaymentDetail = {
    paymentUuid: string;
    tradeUuid: string;
    productUuid: string;
    productName: string;
    amount: number;
    currencyCode: string;
    methodCode: string;
    methodLabel: string;
    status: string;
    statusLabel: string;
    createdAt?: string;
    approvedAt?: string;
    canceledAt?: string;
    refundedAt?: string;
};

export type PaymentDetailResult =
    | { ok: true; detail: PaymentDetail }
    | { ok: false; message: string; notFound?: boolean; forbidden?: boolean };

export type CreatePaymentInput = {
    tradeUuid: string;
    methodCode: "CARD" | "MOBILE" | "PAYPAL" | "APPLE_PAY" | "GOOGLE_PAY";
    termsCode: string;
    termsVersion: string;
    termsAgreed: boolean;
    // 최초 요청 전에 클라이언트가 만들어 보관한 키. 재시도는 같은 키를 넘긴다.
    idempotencyKey: string;
};

export type CreatePaymentDetail = {
    paymentUuid: string;
    tradeUuid: string;
    amount: number;
    currencyCode: string;
    status: string;
    statusLabel: string;
    checkoutUrl: string;
    reused: boolean;
    idempotencyKey: string;
};

export type CreatePaymentResult =
    | { ok: true; payment: CreatePaymentDetail }
    | {
          ok: false;
          message: string;
          status?: number;
          errorCode?: number;
          retryWithNewKey?: boolean;
      };

export type CancelPaymentResult =
    | { ok: true; paymentUuid: string; status: string; canceledAt?: string }
    | { ok: false; message: string; status?: number };

export type RefundPaymentInput = {
    paymentUuid: string;
    reason: string;
    // 최초 요청 전에 클라이언트가 만들어 보관한 키. 재시도는 같은 키를 넘긴다.
    idempotencyKey: string;
};

export type RefundPaymentDetail = {
    paymentUuid: string;
    refundUuid: string;
    paymentStatus: string;
    refundStatus: string;
    refundStatusLabel: string;
    amount: number;
    currencyCode: string;
    completedAt?: string;
};

export type RefundPaymentResult =
    | { ok: true; refund: RefundPaymentDetail }
    | {
          ok: false;
          message: string;
          status?: number;
          errorCode?: number;
      };

export type RefundDetailResult =
    | { ok: true; detail: RefundDetail }
    | { ok: false; message: string; notFound?: boolean; forbidden?: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function readString(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function readUuid(value: unknown): string | undefined {
    const text = readString(value);

    if (!text) {
        return undefined;
    }

    // 시드 trade UUID는 RFC version/variant가 아닐 수 있어 결제 생성과 같은 형식만 본다.
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)) {
        return undefined;
    }

    return text;
}

function readNumber(value: unknown): number | undefined {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }

    if (typeof value === "string" && value.trim() !== "") {
        const parsed = Number(value);

        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }

    return undefined;
}

function formatDateTime(value: string | undefined): string | undefined {
    if (!value) {
        return undefined;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const hh = String(date.getHours()).padStart(2, "0");
    const mi = String(date.getMinutes()).padStart(2, "0");

    return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;
}

function isPaymentApiConfigured(): boolean {
    return Boolean(process.env.PAYMENT_API_URL?.trim());
}

function readPaymentApiUrl(): string {
    const url = process.env.PAYMENT_API_URL?.trim().replace(/\/$/, "");

    if (!url) {
        throw new Error("PAYMENT_API_URL이 없습니다.");
    }

    return url;
}

function toStatusLabel(status: string): string {
    return PAYMENT_STATUS_LABEL[status] ?? status;
}

function toMethodLabel(methodCode: string): string {
    return PAYMENT_METHOD_LABEL[methodCode] ?? methodCode;
}

async function readPaymentMemberId(): Promise<void> {
    // 만료·쿠키 쌍만 로컬에서 구분한다. 요청 신원은 Access Token과 Gateway 검증이다.
    const session = await readAuthMemberSession();

    if (session.ok) {
        return;
    }

    if (session.reason === "expired") {
        await clearAuthSession();
        throw new Error(AUTH_SESSION_EXPIRED_MESSAGE);
    }

    throw new Error("로그인이 필요합니다.");
}

function readErrorCode(value: unknown): number | undefined {
    if (!isRecord(value)) {
        return undefined;
    }

    return readNumber(value.code) ?? readNumber(value.errorCode);
}

function readErrorName(value: unknown): string | undefined {
    if (!isRecord(value)) {
        return undefined;
    }

    const candidates = [value.code, value.error, value.errorCode, value.name];

    for (const candidate of candidates) {
        if (typeof candidate !== "string") {
            continue;
        }

        const name = candidate.trim();

        if (name === "" || Number.isFinite(Number(name))) {
            continue;
        }

        return name;
    }

    return undefined;
}

async function paymentAuthExpiredResult(): Promise<{ ok: false; message: string }> {
    // Gateway 401은 로컬 쿠키가 남아 있어도 토큰이 폐기된 상태다.
    await clearAuthSession();

    return {
        ok: false,
        message: AUTH_SESSION_EXPIRED_MESSAGE,
    };
}

async function readErrorPayload(response: Response): Promise<{ message?: string; code?: number }> {
    try {
        const body: unknown = await response.json();

        if (!isRecord(body)) {
            return {};
        }

        return {
            message:
                typeof body.message === "string" && body.message.trim() !== ""
                    ? body.message.trim()
                    : undefined,
            code: readErrorCode(body),
        };
    } catch {
        return {};
    }
}

async function readErrorMessage(response: Response): Promise<string | undefined> {
    return (await readErrorPayload(response)).message;
}

function parsePaymentDetail(value: unknown): PaymentDetail {
    if (!isRecord(value)) {
        throw new Error("결제 상세 응답 형식이 다릅니다.");
    }

    // ApiResponse 래퍼(data) 또는 본문 직접
    const data = isRecord(value.data) ? value.data : value;
    const paymentUuid = readUuid(data.paymentUuid);
    const tradeUuid = readUuid(data.tradeUuid) ?? "";
    const productUuid = readUuid(data.productUuid) ?? "";
    const productName = readString(data.productName) ?? "";
    const amount = readNumber(data.amount);
    const currencyCode = readString(data.currencyCode) ?? "USD";
    const methodCode = readString(data.methodCode) ?? "";
    const status = readString(data.status) ?? "";

    if (!paymentUuid || amount === undefined || methodCode === "" || status === "") {
        throw new Error("결제 상세 응답에 필수 값이 없습니다.");
    }

    return {
        paymentUuid,
        tradeUuid,
        productUuid,
        productName,
        amount,
        currencyCode,
        methodCode,
        methodLabel: toMethodLabel(methodCode),
        status,
        statusLabel: toStatusLabel(status),
        createdAt: formatDateTime(readString(data.createdAt)),
        approvedAt: formatDateTime(readString(data.approvedAt)),
        canceledAt: formatDateTime(readString(data.canceledAt)),
        refundedAt: formatDateTime(readString(data.refundedAt)),
    };
}

async function buildPaymentHeaders(): Promise<Record<string, string>> {
    const authorization = await readAuthAccessToken();

    if (!authorization) {
        throw new Error("로그인이 필요해요. Gateway 결제 API는 Access Token이 필요합니다.");
    }

    // Gateway가 서명을 검증한 뒤에만 내부 토큰을 발급한다. 클라이언트가 붙인 신원 헤더는 보내지 않는다.
    return {
        Accept: "application/json",
        Authorization: authorization,
    };
}

function parseCreatePayment(
    value: unknown,
    idempotencyKey: string,
    reused: boolean,
): CreatePaymentDetail {
    if (!isRecord(value)) {
        throw new Error("결제 생성 응답 형식이 다릅니다.");
    }

    const data = isRecord(value.data) ? value.data : value;
    const paymentUuid = readUuid(data.paymentUuid);
    const tradeUuid = readUuid(data.tradeUuid) ?? "";
    const amount = readNumber(data.amount);
    const currencyCode = readString(data.currencyCode) ?? "USD";
    const status = readString(data.status) ?? "";
    const checkoutUrl = readString(data.checkoutUrl);

    if (!paymentUuid || amount === undefined || status === "" || !checkoutUrl) {
        throw new Error("결제 생성 응답에 필수 값이 없습니다.");
    }

    if (!checkoutUrl.startsWith("https://") && !checkoutUrl.startsWith("http://")) {
        throw new Error("결제 세션 URL 형식이 올바르지 않습니다.");
    }

    return {
        paymentUuid,
        tradeUuid,
        amount,
        currencyCode,
        status,
        statusLabel: toStatusLabel(status),
        checkoutUrl,
        reused,
        idempotencyKey,
    };
}

function shouldRetryWithNewKey(
    status: number,
    errorCode: number | undefined,
    errorName: string | undefined,
): boolean {
    // 502/5200·4900·4902·4904는 생성 여부가 불확실하거나 활성 결제가 남을 수 있어 키를 바꾸지 않는다.
    // 409 + 4905(PAYMENT_RETRY_WITH_NEW_KEY)만 FAILED/CANCELED 확정 후 신규 키 신호다.
    if (status !== 409) {
        return false;
    }

    return errorCode === 4905 || errorName === "PAYMENT_RETRY_WITH_NEW_KEY";
}

// POST /api/v1/payments — Stripe Checkout Session 생성, checkoutUrl 반환.
export async function createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const tradeUuid = input.tradeUuid.trim();
    const idempotencyKey = input.idempotencyKey.trim();

    if (!readUuid(tradeUuid)) {
        return { ok: false, message: "거래 UUID 형식이 올바르지 않아요." };
    }

    if (idempotencyKey === "") {
        return { ok: false, message: "결제 요청 키가 없어 다시 시도해 주세요." };
    }

    if (!input.termsAgreed) {
        return { ok: false, message: "결제 약관에 동의해 주세요." };
    }

    if (!isPaymentApiConfigured()) {
        return { ok: false, message: "PAYMENT_API_URL이 없어 결제 요청을 보내지 않습니다." };
    }

    try {
        const headers = await buildPaymentHeaders();
        await readPaymentMemberId();
        headers["Content-Type"] = "application/json";
        headers["Idempotency-Key"] = idempotencyKey;

        const response = await fetch(`${readPaymentApiUrl()}${PAYMENT_API_PATH}`, {
            method: "POST",
            headers,
            body: JSON.stringify({
                tradeUuid,
                methodCode: input.methodCode,
                termsCode: input.termsCode.trim(),
                termsVersion: input.termsVersion.trim(),
                termsAgreed: true,
            }),
            cache: "no-store",
            signal: AbortSignal.timeout(PAYMENT_API_TIMEOUT_MS),
        });

        const body: unknown = await response.json().catch(() => undefined);
        const message =
            isRecord(body) && typeof body.message === "string" && body.message.trim() !== ""
                ? body.message.trim()
                : undefined;
        const errorCode = readErrorCode(body);
        const errorName = readErrorName(body);

        if (response.status === 401) {
            return {
                ...(await paymentAuthExpiredResult()),
                status: 401,
            };
        }

        if (response.status === 201 || response.status === 200) {
            return {
                ok: true,
                payment: parseCreatePayment(body, idempotencyKey, response.status === 200),
            };
        }

        return {
            ok: false,
            status: response.status,
            errorCode,
            retryWithNewKey: shouldRetryWithNewKey(response.status, errorCode, errorName),
            message: message ?? `결제 요청에 실패했어요. (${response.status}) ${PAYMENT_API_PATH}`,
        };
    } catch (error) {
        const message = error instanceof Error ? error.message : "결제 요청을 보내지 못했습니다.";

        if (message === AUTH_SESSION_EXPIRED_MESSAGE || message.includes("로그인이 필요")) {
            return { ok: false, message };
        }

        return {
            ok: false,
            message: /PAYMENT_API_URL|연결하지|fetch|timeout/i.test(message)
                ? "결제 서비스에 연결하지 못했어요. PAYMENT_API_URL을 확인해 주세요."
                : message,
        };
    }
}

// GET /api/v1/payments/{paymentUuid}
export async function getPaymentDetail(paymentUuid: string): Promise<PaymentDetailResult> {
    const id = paymentUuid.trim();

    if (!readUuid(id)) {
        return { ok: false, message: "결제 UUID 형식이 올바르지 않아요." };
    }

    if (!isPaymentApiConfigured()) {
        return { ok: false, message: "PAYMENT_API_URL이 없어 결제 상세를 조회하지 않습니다." };
    }

    try {
        const headers = await buildPaymentHeaders();
        await readPaymentMemberId();
        const response = await fetch(`${readPaymentApiUrl()}${PAYMENT_API_PATH}/${id}`, {
            method: "GET",
            headers,
            cache: "no-store",
            signal: AbortSignal.timeout(PAYMENT_API_TIMEOUT_MS),
        });

        if (response.status === 401) {
            return await paymentAuthExpiredResult();
        }

        if (response.status === 404) {
            return {
                ok: false,
                notFound: true,
                message: (await readErrorMessage(response)) ?? "결제 정보를 찾을 수 없어요.",
            };
        }

        if (response.status === 403) {
            return {
                ok: false,
                forbidden: true,
                message: (await readErrorMessage(response)) ?? "결제 정보에 접근할 수 없어요.",
            };
        }

        if (!response.ok) {
            return {
                ok: false,
                message:
                    (await readErrorMessage(response)) ??
                    `결제 서비스 응답 ${response.status}. ${PAYMENT_API_PATH}/{paymentUuid}`,
            };
        }

        const body: unknown = await response.json();

        return { ok: true, detail: parsePaymentDetail(body) };
    } catch (error) {
        const message = error instanceof Error ? error.message : "결제 상세를 불러오지 못했습니다.";

        if (message === AUTH_SESSION_EXPIRED_MESSAGE || message === "로그인이 필요합니다.") {
            return { ok: false, message };
        }

        return {
            ok: false,
            message: /PAYMENT_API_URL|연결하지|fetch/i.test(message)
                ? "결제 서비스에 연결하지 못했어요. PAYMENT_API_URL을 확인해 주세요."
                : message,
        };
    }
}

function parseCancelPayment(value: unknown): {
    paymentUuid: string;
    status: string;
    canceledAt?: string;
} {
    if (!isRecord(value)) {
        throw new Error("결제 취소 응답 형식이 다릅니다.");
    }

    const data = isRecord(value.data) ? value.data : value;
    const paymentUuid = readUuid(data.paymentUuid);
    const status = readString(data.status) ?? "";

    if (!paymentUuid || status === "") {
        throw new Error("결제 취소 응답에 필수 값이 없습니다.");
    }

    return {
        paymentUuid,
        status,
        canceledAt: formatDateTime(readString(data.canceledAt)),
    };
}

// POST /api/v1/payments/{paymentUuid}/cancel — open Session을 Expire하고 원장을 CANCELED로 맞춘다.
export async function cancelPayment(paymentUuid: string): Promise<CancelPaymentResult> {
    const id = paymentUuid.trim();

    if (!readUuid(id)) {
        return { ok: false, message: "결제 UUID 형식이 올바르지 않아요." };
    }

    if (!isPaymentApiConfigured()) {
        return { ok: false, message: "PAYMENT_API_URL이 없어 결제 취소를 보내지 않습니다." };
    }

    try {
        const headers = await buildPaymentHeaders();
        await readPaymentMemberId();
        const response = await fetch(`${readPaymentApiUrl()}${PAYMENT_API_PATH}/${id}/cancel`, {
            method: "POST",
            headers,
            cache: "no-store",
            signal: AbortSignal.timeout(PAYMENT_API_TIMEOUT_MS),
        });
        const body: unknown = await response.json().catch(() => undefined);
        const message =
            isRecord(body) && typeof body.message === "string" && body.message.trim() !== ""
                ? body.message.trim()
                : undefined;

        if (response.status === 401) {
            return {
                ...(await paymentAuthExpiredResult()),
                status: 401,
            };
        }

        if (!response.ok) {
            return {
                ok: false,
                status: response.status,
                message:
                    message ??
                    `결제 취소에 실패했어요. (${response.status}) ${PAYMENT_API_PATH}/{paymentUuid}/cancel`,
            };
        }

        try {
            return { ok: true, ...parseCancelPayment(body) };
        } catch (error) {
            return {
                ok: false,
                message: error instanceof Error ? error.message : "결제 취소 응답을 읽지 못했어요.",
            };
        }
    } catch (error) {
        const message = error instanceof Error ? error.message : "결제 취소를 보내지 못했습니다.";

        if (message === AUTH_SESSION_EXPIRED_MESSAGE || message.includes("로그인이 필요")) {
            return { ok: false, message };
        }

        return {
            ok: false,
            message: /PAYMENT_API_URL|연결하지|fetch|timeout/i.test(message)
                ? "결제 서비스에 연결하지 못했어요. PAYMENT_API_URL을 확인해 주세요."
                : message,
        };
    }
}

function parseRefundPayment(value: unknown): RefundPaymentDetail {
    if (!isRecord(value)) {
        throw new Error("결제 환불 응답 형식이 다릅니다.");
    }

    const data = isRecord(value.data) ? value.data : value;
    const paymentUuid = readUuid(data.paymentUuid);
    const refundUuid = readUuid(data.refundUuid);
    const paymentStatus = readString(data.paymentStatus) ?? "";
    const refundStatus = readString(data.refundStatus) ?? "";
    const amount = readNumber(data.amount);
    const currencyCode = readString(data.currencyCode) ?? "USD";

    if (
        !paymentUuid ||
        !refundUuid ||
        paymentStatus === "" ||
        refundStatus === "" ||
        amount === undefined
    ) {
        throw new Error("결제 환불 응답에 필수 값이 없습니다.");
    }

    return {
        paymentUuid,
        refundUuid,
        paymentStatus,
        refundStatus,
        refundStatusLabel: toRefundStatusLabel(refundStatus),
        amount,
        currencyCode,
        completedAt: formatDateTime(readString(data.completedAt)),
    };
}

function parseRefundDetail(value: unknown): RefundDetail {
    if (!isRecord(value)) {
        throw new Error("환불 상세 응답 형식이 다릅니다.");
    }

    const data = isRecord(value.data) ? value.data : value;
    const refundUuid = readUuid(data.refundUuid);
    const paymentUuid = readUuid(data.paymentUuid);
    const refundAmount = readNumber(data.refundAmount);
    const currencyCode = readString(data.currencyCode) ?? "USD";
    const refundStatus = readString(data.refundStatus) ?? "";
    const reason = readString(data.reason) ?? "";

    if (!refundUuid || !paymentUuid || refundAmount === undefined || refundStatus === "") {
        throw new Error("환불 상세 응답에 필수 값이 없습니다.");
    }

    return {
        refundUuid,
        paymentUuid,
        refundAmount,
        currencyCode,
        refundStatus,
        refundStatusLabel: toRefundStatusLabel(refundStatus),
        reason,
        requestedAt: formatDateTime(readString(data.requestedAt)),
        refundedAt: formatDateTime(readString(data.refundedAt)),
    };
}

function readRefundFailureMessage(
    status: number,
    message: string | undefined,
    errorCode: number | undefined,
): string {
    if (message) {
        return message;
    }

    if (status === 409 && errorCode === 4901) {
        return "같은 환불 요청 키에 다른 사유가 전달됐어요. 이전 사유로 다시 시도해 주세요.";
    }

    if (status === 409 && errorCode === 4900) {
        return "지금은 이 결제를 환불할 수 없어요. 결제·환불 상태를 다시 확인해 주세요.";
    }

    return `환불 요청에 실패했어요. (${status}) ${PAYMENT_API_PATH}/{paymentUuid}/refund`;
}

// POST /api/v1/payments/{paymentUuid}/refund — SUCCEEDED 결제를 전액 환불한다.
export async function refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    const id = input.paymentUuid.trim();
    const reason = input.reason.trim();
    const idempotencyKey = input.idempotencyKey.trim();

    if (!readUuid(id)) {
        return { ok: false, message: "결제 UUID 형식이 올바르지 않아요." };
    }

    if (reason === "") {
        return { ok: false, message: "환불 사유를 입력해 주세요." };
    }

    if (reason.length > REFUND_REASON_MAX_LENGTH) {
        return {
            ok: false,
            message: `환불 사유는 ${REFUND_REASON_MAX_LENGTH}자를 넘을 수 없어요.`,
        };
    }

    if (idempotencyKey === "") {
        return { ok: false, message: "환불 요청 키가 없어 다시 시도해 주세요." };
    }

    if (!isPaymentApiConfigured()) {
        return { ok: false, message: "PAYMENT_API_URL이 없어 환불 요청을 보내지 않습니다." };
    }

    try {
        const headers = await buildPaymentHeaders();
        await readPaymentMemberId();
        headers["Content-Type"] = "application/json";
        headers["Idempotency-Key"] = idempotencyKey;

        const response = await fetch(`${readPaymentApiUrl()}${PAYMENT_API_PATH}/${id}/refund`, {
            method: "POST",
            headers,
            body: JSON.stringify({ reason }),
            cache: "no-store",
            signal: AbortSignal.timeout(PAYMENT_API_TIMEOUT_MS),
        });
        const body: unknown = await response.json().catch(() => undefined);
        const message =
            isRecord(body) && typeof body.message === "string" && body.message.trim() !== ""
                ? body.message.trim()
                : undefined;
        const errorCode = readErrorCode(body);

        if (response.status === 401) {
            return {
                ...(await paymentAuthExpiredResult()),
                status: 401,
            };
        }

        if (response.status === 403) {
            return {
                ok: false,
                status: 403,
                errorCode,
                message: message ?? "이 결제를 환불할 권한이 없어요.",
            };
        }

        if (response.status === 404) {
            return {
                ok: false,
                status: 404,
                errorCode,
                message: message ?? "결제 정보를 찾을 수 없어요.",
            };
        }

        if (!response.ok) {
            return {
                ok: false,
                status: response.status,
                errorCode,
                message: readRefundFailureMessage(response.status, message, errorCode),
            };
        }

        try {
            return { ok: true, refund: parseRefundPayment(body) };
        } catch (error) {
            return {
                ok: false,
                message: error instanceof Error ? error.message : "결제 환불 응답을 읽지 못했어요.",
            };
        }
    } catch (error) {
        const message = error instanceof Error ? error.message : "환불 요청을 보내지 못했습니다.";

        if (message === AUTH_SESSION_EXPIRED_MESSAGE || message.includes("로그인이 필요")) {
            return { ok: false, message };
        }

        return {
            ok: false,
            message: /PAYMENT_API_URL|연결하지|fetch|timeout/i.test(message)
                ? "결제 서비스에 연결하지 못했어요. PAYMENT_API_URL을 확인해 주세요."
                : message,
        };
    }
}

// GET /api/v1/payments/{paymentUuid}/refund — 최근 환불 1건. 없으면 404.
export async function getRefundDetail(paymentUuid: string): Promise<RefundDetailResult> {
    const id = paymentUuid.trim();

    if (!readUuid(id)) {
        return { ok: false, message: "결제 UUID 형식이 올바르지 않아요." };
    }

    if (!isPaymentApiConfigured()) {
        return { ok: false, message: "PAYMENT_API_URL이 없어 환불 정보를 조회하지 않습니다." };
    }

    try {
        const headers = await buildPaymentHeaders();
        await readPaymentMemberId();
        const response = await fetch(`${readPaymentApiUrl()}${PAYMENT_API_PATH}/${id}/refund`, {
            method: "GET",
            headers,
            cache: "no-store",
            signal: AbortSignal.timeout(PAYMENT_API_TIMEOUT_MS),
        });

        if (response.status === 401) {
            return await paymentAuthExpiredResult();
        }

        if (response.status === 404) {
            return {
                ok: false,
                notFound: true,
                message: (await readErrorMessage(response)) ?? "환불 정보가 없어요.",
            };
        }

        if (response.status === 403) {
            return {
                ok: false,
                forbidden: true,
                message: (await readErrorMessage(response)) ?? "환불 정보에 접근할 수 없어요.",
            };
        }

        if (!response.ok) {
            return {
                ok: false,
                message:
                    (await readErrorMessage(response)) ??
                    `결제 서비스 응답 ${response.status}. ${PAYMENT_API_PATH}/{paymentUuid}/refund`,
            };
        }

        const body: unknown = await response.json();

        return { ok: true, detail: parseRefundDetail(body) };
    } catch (error) {
        const message = error instanceof Error ? error.message : "환불 정보를 불러오지 못했습니다.";

        if (message === AUTH_SESSION_EXPIRED_MESSAGE || message === "로그인이 필요합니다.") {
            return { ok: false, message };
        }

        return {
            ok: false,
            message: /PAYMENT_API_URL|연결하지|fetch/i.test(message)
                ? "결제 서비스에 연결하지 못했어요. PAYMENT_API_URL을 확인해 주세요."
                : message,
        };
    }
}

export async function isPaymentDetailConfigured(): Promise<boolean> {
    return isPaymentApiConfigured();
}
