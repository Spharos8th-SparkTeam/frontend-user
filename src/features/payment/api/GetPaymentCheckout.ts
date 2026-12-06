import { listShippingAddresses } from "@/features/address/api/ShippingAddressApi";
import type { ShippingAddress } from "@/features/address/model/ShippingAddress";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { findChatPurchaseCheckoutContext } from "@/features/chat/api/GetChatList";
import {
    calcPaymentAmount,
    type PaymentCheckout,
    type PaymentMethod,
} from "@/features/payment/model/PaymentCheckout";
import checkoutMocks from "@/features/payment/mocks/checkout.json";

export type PaymentSubmission = {
    purchaseUuid: string;
    addressId: string;
    paymentMethod: PaymentMethod;
    roomId?: string;
};

const PAYMENT_SUBMISSION_KEY = "respark-payment-submissions";

function readSubmissionMap(): Record<string, PaymentSubmission> {
    if (typeof window === "undefined") {
        return {};
    }

    try {
        const raw = window.localStorage.getItem(PAYMENT_SUBMISSION_KEY);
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

// API 연동 전: 승인 상태 구매의 결제 시점 선택값만 남긴다. 통관번호는 저장하지 않는다.
export function recordPaymentSubmission(submission: PaymentSubmission): void {
    if (typeof window === "undefined") {
        return;
    }

    try {
        const map = readSubmissionMap();
        map[submission.purchaseUuid] = {
            purchaseUuid: submission.purchaseUuid,
            addressId: submission.addressId,
            paymentMethod: submission.paymentMethod,
            roomId: submission.roomId,
        };
        window.localStorage.setItem(PAYMENT_SUBMISSION_KEY, JSON.stringify(map));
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
    const defaultAddress =
        addresses.find((address) => address.defaultAddress) ?? addresses[0];

    return defaultAddress?.id ?? "";
}

function readCheckoutProduct(purchaseUuid: string): {
    purchaseUuid: string;
    roomId: string;
    product: {
        id: string;
        title: string;
        imageUrl: string;
        price: number;
    };
    customsCode: string;
    membershipApplied: boolean;
} {
    const key = purchaseUuid.trim();
    const fromChat = findChatPurchaseCheckoutContext(key);

    // 유효한 구매자 구매 요청이 없으면 체크아웃을 만들지 않는다.
    if (!fromChat) {
        throw new Error("유효한 구매 요청을 찾을 수 없습니다.");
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
    };
}

function throwAddressLookupError(
    addressResult: Extract<Awaited<ReturnType<typeof listShippingAddresses>>, { ok: false }>,
): never {
    if (
        addressResult.reason === "expired" ||
        addressResult.message === AUTH_SESSION_EXPIRED_MESSAGE
    ) {
        throw new Error(AUTH_SESSION_EXPIRED_MESSAGE);
    }

    throw new Error(addressResult.message);
}

export async function getPaymentCheckout(
    purchaseUuid: string,
    expectedMemberId: string,
): Promise<PaymentCheckout> {
    const raw = readCheckoutProduct(purchaseUuid);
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
        amount: calcPaymentAmount(raw.product.price, raw.membershipApplied),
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
