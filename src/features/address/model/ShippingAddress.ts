export const SHIPPING_ADDRESS_LIMIT = 10;
export const SHIPPING_ADDRESS_PAGE_SIZE = 5;

export type ShippingAddress = {
    id: string;
    recipientName: string;
    phoneNumber: string;
    addressLine: string;
    addressDetail: string;
    postcode: string;
    defaultAddress: boolean;
};

export type ShippingAddressDraft = {
    recipientName: string;
    phoneNumber: string;
    addressLine: string;
    addressDetail: string;
    postcode: string;
    defaultAddress: boolean;
};

export function createEmptyShippingAddressDraft(): ShippingAddressDraft {
    return {
        recipientName: "",
        phoneNumber: "",
        addressLine: "",
        addressDetail: "",
        postcode: "",
        defaultAddress: false,
    };
}

export function toShippingAddressDraft(address: ShippingAddress): ShippingAddressDraft {
    return {
        recipientName: address.recipientName,
        phoneNumber: address.phoneNumber,
        addressLine: address.addressLine,
        addressDetail: address.addressDetail,
        postcode: address.postcode,
        defaultAddress: address.defaultAddress,
    };
}

export function formatPhoneNumber(value: string): string {
    const digits = value.replace(/\D/g, "").slice(0, 11);

    if (digits.length <= 3) {
        return digits;
    }

    if (digits.length <= 7) {
        return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    }

    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

export function formatShippingAddressLine(address: ShippingAddress): string {
    const detail = address.addressDetail.trim();

    return `(${address.postcode}) ${address.addressLine}${detail ? ` ${detail}` : ""}`;
}

export function validateShippingAddressDraft(
    draft: ShippingAddressDraft,
): string | undefined {
    if (draft.recipientName.trim() === "") {
        return "수령인 이름을 입력해 주세요.";
    }

    if (draft.phoneNumber.replace(/\D/g, "").length < 10) {
        return "연락처를 입력해 주세요.";
    }

    if (draft.postcode.trim() === "") {
        return "우편번호를 입력해 주세요.";
    }

    if (draft.addressLine.trim() === "") {
        return "주소를 입력해 주세요.";
    }

    if (draft.addressDetail.trim() === "") {
        return "상세 주소를 입력해 주세요.";
    }

    return undefined;
}

// 기본 배송지는 항상 하나다. 새 기본이 오면 나머지를 해제하고, 없으면 첫 주소를 기본으로 둔다.
export function withSingleDefaultAddress(
    addresses: ShippingAddress[],
    preferredId?: string,
): ShippingAddress[] {
    if (addresses.length === 0) {
        return [];
    }

    const preferred =
        preferredId && addresses.some((address) => address.id === preferredId)
            ? preferredId
            : addresses.find((address) => address.defaultAddress)?.id ?? addresses[0].id;

    return addresses.map((address) => ({
        ...address,
        defaultAddress: address.id === preferred,
    }));
}

export function sortShippingAddresses(addresses: ShippingAddress[]): ShippingAddress[] {
    return [...addresses].sort((left, right) => {
        if (left.defaultAddress === right.defaultAddress) {
            return 0;
        }

        return left.defaultAddress ? -1 : 1;
    });
}
