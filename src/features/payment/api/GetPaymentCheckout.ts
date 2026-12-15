import { listShippingAddresses } from "@/features/address/api/ShippingAddressApi";
import type { ShippingAddressAuthFailureReason } from "@/features/address/api/ShippingAddressResult";
import type { ShippingAddress } from "@/features/address/model/ShippingAddress";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { findChatPurchaseCheckoutContext } from "@/features/chat/api/GetChatList";
import { fetchTradeDetail } from "@/features/order/api/TradeApi";
import { ORDER_TAB } from "@/features/order/model/Order";
import {
    calcPaymentAmount,
    type PaymentCheckout,
    type PaymentMethod,
} from "@/features/payment/model/PaymentCheckout";
import { isPaymentTradeUuid } from "@/features/payment/model/PaymentCreate";
import checkoutMocks from "@/features/payment/mocks/checkout.json";
import { readCurrentProductCard } from "@/features/product/api/ReadCurrentProductCard";

export type PaymentCheckoutAuthReason = Extract<
    ShippingAddressAuthFailureReason,
    "expired" | "unauthorized" | "member_mismatch"
>;

export class PaymentCheckoutAuthError extends Error {
    readonly reason: PaymentCheckoutAuthReason;

    constructor(message: string, reason: PaymentCheckoutAuthReason) {
        super(message);
        this.name = "PaymentCheckoutAuthError";
        this.reason = reason;
    }
}

export function isPaymentCheckoutAuthError(error: unknown): error is PaymentCheckoutAuthError {
    return error instanceof PaymentCheckoutAuthError;
}

export type PaymentSubmission = {
    purchaseUuid: string;
    addressId: string;
    paymentMethod: PaymentMethod;
    roomId?: string;
};

const PAYMENT_SUBMISSION_KEY_PREFIX = "respark-payment-submissions";
const MEMBER_SESSION_KEY = "respark-member";
const LEGACY_PAYMENT_SUBMISSION_KEY = "respark-payment-submissions";

function getPaymentMemberScope(): string {
    if (typeof window === "undefined") {
        return "guest";
    }

    try {
        const raw = window.localStorage.getItem(MEMBER_SESSION_KEY);
        const parsed = raw ? (JSON.parse(raw) as { memberId?: unknown; email?: unknown }) : null;

        if (typeof parsed?.memberId === "string" && parsed.memberId.trim() !== "") {
            return parsed.memberId.trim();
        }

        if (typeof parsed?.email === "string" && parsed.email.trim() !== "") {
            return parsed.email.trim();
        }
    } catch {
        return "guest";
    }

    return "guest";
}

function paymentSubmissionKey(scope = getPaymentMemberScope()): string {
    return `${PAYMENT_SUBMISSION_KEY_PREFIX}:${scope}`;
}

function discardLegacyPaymentSubmissionKey() {
    if (typeof window === "undefined") {
        return;
    }

    // 소유자 없는 공통 키는 어떤 회원에게도 넘기지 않고 버린다.
    if (window.localStorage.getItem(LEGACY_PAYMENT_SUBMISSION_KEY) !== null) {
        window.localStorage.removeItem(LEGACY_PAYMENT_SUBMISSION_KEY);
    }
}

function readSubmissionMap(): Record<string, PaymentSubmission> {
    if (typeof window === "undefined") {
        return {};
    }

    discardLegacyPaymentSubmissionKey();

    try {
        const raw = window.localStorage.getItem(paymentSubmissionKey());
        const parsed = raw ? (JSON.parse(raw) as unknown) : {};

        return parsed && typeof parsed === "object"
            ? (parsed as Record<string, PaymentSubmission>)
            : {};
    } catch {
        return {};
    }
}

export function readPaymentSubmission(purchaseUuid: string): PaymentSubmission | null {
    const key = purchaseUuid.trim();

    if (key === "") {
        return null;
    }

    return readSubmissionMap()[key] ?? null;
}

// API 연동 전: 승인 상태 구매의 결제 시점 선택값만 회원 범위에 남긴다. 통관번호는 저장하지 않는다.
export function recordPaymentSubmission(submission: PaymentSubmission): void {
    if (typeof window === "undefined") {
        return;
    }

    try {
        discardLegacyPaymentSubmissionKey();
        const map = readSubmissionMap();
        map[submission.purchaseUuid] = {
            purchaseUuid: submission.purchaseUuid,
            addressId: submission.addressId,
            paymentMethod: submission.paymentMethod,
            roomId: submission.roomId,
        };
        window.localStorage.setItem(paymentSubmissionKey(), JSON.stringify(map));
    } catch {
        // 목업 저장 실패는 결제 완료 흐름을 막지 않는다.
    }
}

type RawCheckoutExtra = {
    purchaseUuid: string;
    customsCode?: string;
    membershipApplied?: boolean;
};

const CHECKOUT_EXTRA_BY_ID = checkoutMocks as Record<string, RawCheckoutExtra>;

function pickDefaultAddressId(addresses: ShippingAddress[]): string {
    const defaultAddress = addresses.find((address) => address.defaultAddress) ?? addresses[0];

    return defaultAddress?.id ?? "";
}

function readStoredOrderShippingAddress(value: string | undefined): string {
    const trimmed = value?.trim() ?? "";

    if (trimmed === "" || trimmed === "-") {
        return "";
    }

    return trimmed;
}

type CheckoutProductSource = {
    purchaseUuid: string;
    roomId?: string;
    product: {
        id: string;
        title: string;
        imageUrl: string;
        price: number;
    };
    customsCode: string;
    membershipApplied: boolean;
    shippingFee: number;
    fromTrade: boolean;
    orderShippingRecipientName?: string;
    orderShippingAddress?: string;
    paymentUuid?: string;
};

function readCheckoutProductFromChat(purchaseUuid: string): CheckoutProductSource | null {
    const key = purchaseUuid.trim();
    const fromChat = findChatPurchaseCheckoutContext(key);

    if (!fromChat) {
        return null;
    }

    const extra = CHECKOUT_EXTRA_BY_ID[key];

    return {
        purchaseUuid: key,
        roomId: fromChat.roomId,
        product: {
            id: fromChat.productId,
            title: fromChat.productTitle,
            imageUrl: fromChat.productImageUrl,
            price: fromChat.productPrice,
        },
        customsCode: extra?.customsCode?.trim() ?? "",
        membershipApplied: Boolean(extra?.membershipApplied),
        shippingFee: 0,
        fromTrade: false,
    };
}

// 채팅 목업에 없으면 구매/배송 거래 상세로 상품·금액을 채운다.
async function readCheckoutProductFromTrade(tradeUuid: string): Promise<CheckoutProductSource> {
    try {
        const order = await fetchTradeDetail(tradeUuid, ORDER_TAB.BUY);

        if (order.tab !== ORDER_TAB.BUY) {
            throw new Error("구매자 거래만 결제할 수 있어요.");
        }

        return {
            purchaseUuid: order.id,
            product: {
                id: order.productId,
                title: order.productTitle,
                imageUrl: order.productImageUrl,
                price: order.price,
            },
            customsCode: order.customsCode !== "-" ? order.customsCode : "",
            membershipApplied: false,
            shippingFee: order.shippingFee ?? 0,
            fromTrade: true,
            orderShippingRecipientName: order.shippingRecipientName,
            orderShippingAddress: order.shippingAddress,
            paymentUuid: order.paymentUuid,
        };
    } catch (error) {
        const detail = error instanceof Error ? error.message : "";

        if (detail === AUTH_SESSION_EXPIRED_MESSAGE || detail.includes("로그인")) {
            throw new PaymentCheckoutAuthError(
                detail || AUTH_SESSION_EXPIRED_MESSAGE,
                "unauthorized",
            );
        }

        if (detail.includes("권한")) {
            throw new Error(
                "이 거래를 조회할 권한이 없어요. 해당 거래의 구매자 계정으로 로그인한 뒤 다시 시도해 주세요.",
            );
        }

        throw new Error(
            detail.trim() !== ""
                ? detail
                : "거래 정보를 불러오지 못했어요. tradeUuid와 구매/배송 서비스를 확인해 주세요.",
        );
    }
}

async function withCurrentCheckoutProduct(
    source: CheckoutProductSource,
): Promise<CheckoutProductSource> {
    const card = await readCurrentProductCard(source.product.id);

    if (!card) {
        return source;
    }

    return {
        ...source,
        product: {
            ...source.product,
            title: card.title || source.product.title,
            imageUrl: card.imageUrl || source.product.imageUrl,
            // 결제·Stripe 청구는 거래 스냅샷 금액을 쓴다. 현재 상품가로 덮지 않는다.
            price: source.product.price,
        },
    };
}

async function resolveCheckoutProduct(purchaseUuid: string): Promise<CheckoutProductSource> {
    const fromChat = readCheckoutProductFromChat(purchaseUuid);

    if (fromChat) {
        return withCurrentCheckoutProduct(fromChat);
    }

    if (isPaymentTradeUuid(purchaseUuid)) {
        return withCurrentCheckoutProduct(await readCheckoutProductFromTrade(purchaseUuid.trim()));
    }

    throw new Error(
        "유효한 구매 요청을 찾을 수 없습니다. 상품 정보를 복원할 수 없으면 판매자에게 재승인을 요청해 주세요.",
    );
}

function throwAddressLookupError(
    addressResult: Extract<Awaited<ReturnType<typeof listShippingAddresses>>, { ok: false }>,
): never {
    if (
        addressResult.reason === "expired" ||
        addressResult.reason === "unauthorized" ||
        addressResult.reason === "member_mismatch"
    ) {
        throw new PaymentCheckoutAuthError(
            addressResult.message || AUTH_SESSION_EXPIRED_MESSAGE,
            addressResult.reason,
        );
    }

    throw new Error(addressResult.message);
}

export async function getPaymentCheckout(
    purchaseUuid: string,
    expectedMemberId: string,
): Promise<PaymentCheckout> {
    const raw = await resolveCheckoutProduct(purchaseUuid);
    const storedOrderAddress = readStoredOrderShippingAddress(raw.orderShippingAddress);
    const amount = calcPaymentAmount(raw.product.price, raw.membershipApplied, raw.shippingFee);

    // 이미 거래에 구매자 배송지가 있으면 주소록 없이 그 주소로 결제한다.
    if (raw.fromTrade && storedOrderAddress !== "") {
        return {
            purchaseUuid: raw.purchaseUuid,
            roomId: raw.roomId,
            product: raw.product,
            addresses: [],
            defaultAddressId: "",
            customsCode: raw.customsCode,
            amount,
            lockShippingToOrder: true,
            orderShippingRecipientName: raw.orderShippingRecipientName,
            orderShippingAddress: storedOrderAddress,
            paymentUuid: raw.paymentUuid,
        };
    }

    const addressResult = await listShippingAddresses(expectedMemberId);

    if (!addressResult.ok) {
        throwAddressLookupError(addressResult);
    }

    const addresses = addressResult.data.addresses;

    return {
        purchaseUuid: raw.purchaseUuid,
        roomId: raw.roomId,
        product: raw.product,
        addresses,
        defaultAddressId: pickDefaultAddressId(addresses),
        customsCode: raw.customsCode,
        amount,
        // 실거래는 결제 전에 구매자 배송지를 거래에 저장한 뒤, 저장된 주소로 결제한다.
        lockShippingToOrder: raw.fromTrade,
        orderShippingRecipientName: raw.orderShippingRecipientName,
        orderShippingAddress: storedOrderAddress,
        paymentUuid: raw.paymentUuid,
    };
}

export async function reloadPaymentCheckoutAddresses(
    expectedMemberId: string,
): Promise<{ addresses: ShippingAddress[]; defaultAddressId: string }> {
    const addressResult = await listShippingAddresses(expectedMemberId);

    if (!addressResult.ok) {
        throwAddressLookupError(addressResult);
    }

    return {
        addresses: addressResult.data.addresses,
        defaultAddressId: pickDefaultAddressId(addressResult.data.addresses),
    };
}
