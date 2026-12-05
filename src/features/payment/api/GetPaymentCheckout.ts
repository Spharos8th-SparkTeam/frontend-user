import { listShippingAddresses } from "@/features/address/api/ShippingAddressApi";
import type { ShippingAddress } from "@/features/address/model/ShippingAddress";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import {
    calcPaymentAmount,
    type PaymentCheckout,
} from "@/features/payment/model/PaymentCheckout";
import checkoutMocks from "@/features/payment/mocks/checkout.json";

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

function readCheckoutProduct(purchaseUuid: string): RawCheckout {
    const key = purchaseUuid.trim();
    const raw = CHECKOUT_BY_ID[key] ?? CHECKOUT_BY_ID["purchase-demo-1"];

    if (!raw) {
        throw new Error("결제 정보를 찾을 수 없습니다.");
    }

    return {
        ...raw,
        purchaseUuid: key || raw.purchaseUuid,
    };
}

export async function getPaymentCheckout(
    purchaseUuid: string,
    expectedMemberId: string,
): Promise<PaymentCheckout> {
    const raw = readCheckoutProduct(purchaseUuid);
    const addressResult = await listShippingAddresses(expectedMemberId);

    if (!addressResult.ok) {
        if (
            addressResult.reason === "expired" ||
            addressResult.message === AUTH_SESSION_EXPIRED_MESSAGE
        ) {
            throw new Error(AUTH_SESSION_EXPIRED_MESSAGE);
        }

        if (
            addressResult.reason === "unauthorized" ||
            addressResult.reason === "member_mismatch"
        ) {
            throw new Error(addressResult.message);
        }

        throw new Error(addressResult.message);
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
        throw new Error(addressResult.message);
    }

    return {
        addresses: addressResult.data.addresses,
        defaultAddressId: pickDefaultAddressId(addressResult.data.addresses),
    };
}
