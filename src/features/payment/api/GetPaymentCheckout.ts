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
import { PRODUCT_MOCK_LIST } from "@/features/product/mocks/ProductMock";

export type PaymentSubmission = {
    purchaseUuid: string;
    addressId: string;
    paymentMethod: PaymentMethod;
    roomId?: string;
};

const PAYMENT_SUBMISSION_KEY = "respark-payment-submissions";

// API 연동 전: 결제 시점 선택값(배송지·수단)만 남긴다. 통관번호는 저장하지 않는다.
export function recordPaymentSubmission(submission: PaymentSubmission): void {
    if (typeof window === "undefined") {
        return;
    }

    try {
        const raw = window.localStorage.getItem(PAYMENT_SUBMISSION_KEY);
        const map = raw ? (JSON.parse(raw) as Record<string, PaymentSubmission>) : {};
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

type RawCheckout = {
    purchaseUuid: string;
    roomId?: string;
    product: {
        id: string;
        title: string;
        imageUrl: string;
        price: number;
    };
    customsCode?: string;
    membershipApplied?: boolean;
};

const CHECKOUT_BY_ID = checkoutMocks as Record<string, RawCheckout>;

function pickDefaultAddressId(addresses: ShippingAddress[]): string {
    const defaultAddress =
        addresses.find((address) => address.defaultAddress) ?? addresses[0];

    return defaultAddress?.id ?? "";
}

// purchase-${productId}-${Date.now()} 형식에서 상품 ID를 읽는다.
function parseProductIdFromPurchaseUuid(purchaseUuid: string): string | null {
    const match = /^purchase-(.+)-(\d+)$/.exec(purchaseUuid.trim());

    return match?.[1] ?? null;
}

function readCheckoutProduct(purchaseUuid: string): RawCheckout {
    const key = purchaseUuid.trim();
    const raw = CHECKOUT_BY_ID[key];

    if (raw) {
        return {
            ...raw,
            purchaseUuid: key,
        };
    }

    const fromChat = findChatPurchaseCheckoutContext(key);

    if (fromChat) {
        return {
            purchaseUuid: key,
            roomId: fromChat.roomId,
            product: {
                id: fromChat.productId,
                title: fromChat.productTitle,
                imageUrl: fromChat.productImageUrl,
                price: fromChat.productPrice,
            },
            customsCode: "",
            membershipApplied: false,
        };
    }

    const productId = parseProductIdFromPurchaseUuid(key);
    const product = productId
        ? PRODUCT_MOCK_LIST.find((item) => item.id === productId)
        : undefined;

    if (product) {
        return {
            purchaseUuid: key,
            product: {
                id: product.id,
                title: product.title,
                imageUrl: product.imageUrl,
                price: product.price,
            },
            customsCode: "",
            membershipApplied: false,
        };
    }

    throw new Error("결제 정보를 찾을 수 없습니다.");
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
        customsCode: raw.customsCode?.trim() ?? "",
        amount: calcPaymentAmount(raw.product.price, Boolean(raw.membershipApplied)),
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
