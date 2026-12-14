export const SHIPPING_ADDRESS_LIMIT = 10;
export const SHIPPING_ADDRESS_PAGE_SIZE = 5;
export const DEFAULT_SHIPPING_COUNTRY = "US";

export type ShippingAddress = {
    id: string;
    recipientName: string;
    phoneNumber: string;
    addressLine: string;
    addressDetail: string;
    city: string;
    adminArea: string;
    postcode: string;
    country: string;
    defaultAddress: boolean;
};

export type ShippingAddressDraft = {
    recipientName: string;
    phoneNumber: string;
    addressLine: string;
    addressDetail: string;
    city: string;
    adminArea: string;
    postcode: string;
    country: string;
    defaultAddress: boolean;
};

export function createEmptyShippingAddressDraft(): ShippingAddressDraft {
    return {
        recipientName: "",
        phoneNumber: "",
        addressLine: "",
        addressDetail: "",
        city: "",
        adminArea: "",
        postcode: "",
        country: DEFAULT_SHIPPING_COUNTRY,
        defaultAddress: false,
    };
}

export function toShippingAddressDraft(address: ShippingAddress): ShippingAddressDraft {
    return {
        recipientName: address.recipientName,
        phoneNumber: address.phoneNumber,
        addressLine: address.addressLine,
        addressDetail: address.addressDetail,
        city: address.city,
        adminArea: address.adminArea,
        postcode: address.postcode,
        country: address.country || DEFAULT_SHIPPING_COUNTRY,
        defaultAddress: address.defaultAddress,
    };
}

export function formatPhoneNumber(value: string): string {
    const trimmed = value.trim();

    // 국제번호(+…)는 서버가 형식을 검사하지 않으므로 그대로 둔다.
    if (trimmed.startsWith("+")) {
        return trimmed.slice(0, 30);
    }

    const digits = value.replace(/\D/g, "").slice(0, 11);

    if (digits.length <= 3) {
        return digits;
    }

    if (digits.length <= 7) {
        return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    }

    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

export function normalizeShippingCountry(value: string): string {
    return value.trim().toUpperCase().slice(0, 2);
}

export function formatShippingAddressLine(address: ShippingAddress): string {
    const detail = address.addressDetail.trim();
    const locality = [address.city.trim(), address.adminArea.trim()].filter(Boolean).join(", ");
    const country = address.country.trim().toUpperCase();
    const line = [
        address.addressLine.trim(),
        detail,
        locality,
        address.postcode.trim(),
        country,
    ]
        .filter(Boolean)
        .join(", ");

    return line;
}

export function validateShippingAddressDraft(
    draft: ShippingAddressDraft,
): string | undefined {
    if (draft.recipientName.trim() === "") {
        return "수령인 이름을 입력해 주세요.";
    }

    const phone = draft.phoneNumber.trim();
    const digits = phone.replace(/\D/g, "");

    if (!/^\+?[\d\s()-]+$/.test(phone) || digits.length < 8) {
        return "올바른 연락처를 입력해 주세요.";
    }

    if (draft.addressLine.trim() === "") {
        return "주소를 입력해 주세요.";
    }

    if (draft.city.trim() === "") {
        return "도시를 입력해 주세요.";
    }

    if (draft.adminArea.trim() === "") {
        return "주/시·도를 입력해 주세요.";
    }

    if (draft.postcode.trim() === "") {
        return "우편번호를 입력해 주세요.";
    }

    const country = normalizeShippingCountry(draft.country);

    if (!/^[A-Z]{2}$/.test(country)) {
        return "국가는 영문 2자로 입력해 주세요.";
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
