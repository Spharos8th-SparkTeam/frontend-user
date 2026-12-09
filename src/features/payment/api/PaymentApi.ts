"use server";

// 결제 서비스는 브라우저 CORS를 열지 않는다. 서버 액션으로만 호출한다.
// GET /api/v1/payments/{paymentUuid} — 구매자 본인 결제 상세.
import {
    clearAuthSession,
    readAuthAccessToken,
    readAuthMemberSession,
} from "@/features/auth/api/AuthSessionCookie";
import { issueGatewayInternalToken } from "@/features/auth/api/GatewayInternalToken";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";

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

    if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            text,
        )
    ) {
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

function isPaymentApiViaGateway(): boolean {
    const flag = process.env.PAYMENT_API_VIA_GATEWAY?.trim().toLowerCase();

    // 명시 설정을 URL 추론보다 우선한다. false인데 포트 8000이면 직접 호출(X-Internal-Token)이다.
    if (flag === "true") {
        return true;
    }

    if (flag === "false") {
        return false;
    }

    const url = process.env.PAYMENT_API_URL?.trim() ?? "";

    return /:\/\/[^/]*:8000(?:\/|$)/.test(url) || /\/\/localhost:8000(?:\/|$)/.test(url);
}

function toStatusLabel(status: string): string {
    return PAYMENT_STATUS_LABEL[status] ?? status;
}

function toMethodLabel(methodCode: string): string {
    return PAYMENT_METHOD_LABEL[methodCode] ?? methodCode;
}

async function readPaymentMemberId(): Promise<string> {
    const session = await readAuthMemberSession();

    if (session.ok) {
        return session.memberId;
    }

    if (session.reason === "expired") {
        await clearAuthSession();
        throw new Error(AUTH_SESSION_EXPIRED_MESSAGE);
    }

    throw new Error("로그인이 필요합니다.");
}

async function readErrorMessage(response: Response): Promise<string | undefined> {
    try {
        const body: unknown = await response.json();

        if (isRecord(body) && typeof body.message === "string" && body.message.trim() !== "") {
            return body.message.trim();
        }
    } catch {
        return undefined;
    }

    return undefined;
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

async function buildPaymentHeaders(memberId: string): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
        Accept: "application/json",
        "X-Member-UUID": memberId,
    };

    if (isPaymentApiViaGateway()) {
        const authorization = await readAuthAccessToken();

        if (!authorization) {
            throw new Error("로그인이 필요해요. Gateway 결제 API는 Access Token이 필요합니다.");
        }

        headers.Authorization = authorization;
        return headers;
    }

    // 결제 서비스 직접 호출: Gateway와 같은 X-Internal-Token을 만든다.
    headers["X-Internal-Token"] = await issueGatewayInternalToken(memberId);

    return headers;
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
        const memberId = await readPaymentMemberId();
        const headers = await buildPaymentHeaders(memberId);
        const response = await fetch(`${readPaymentApiUrl()}${PAYMENT_API_PATH}/${id}`, {
            method: "GET",
            headers,
            cache: "no-store",
            signal: AbortSignal.timeout(PAYMENT_API_TIMEOUT_MS),
        });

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
        const message =
            error instanceof Error ? error.message : "결제 상세를 불러오지 못했습니다.";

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
