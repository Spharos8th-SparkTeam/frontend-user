import type { ShippingAddress } from "@/features/address/model/ShippingAddress";

export const SHIPPING_ADDRESS_MOCK_LIST: ShippingAddress[] = [
    {
        id: "address-1",
        recipientName: "김스파크",
        phoneNumber: "010-0000-0000",
        addressLine: "서울 성동구 연무장길 18",
        addressDetail: "1층",
        postcode: "04782",
        defaultAddress: true,
    },
];
