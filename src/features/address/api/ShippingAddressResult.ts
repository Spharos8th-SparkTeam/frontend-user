export const SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE =
    "로그인한 회원만 배송지를 관리할 수 있어요.";

export type ShippingAddressAuthFailureReason =
    | "expired"
    | "unauthorized"
    | "member_mismatch";

export type ShippingAddressActionResult<T = void> =
    | ({ ok: true } & (T extends void ? object : { data: T }))
    | { ok: false; message: string; reason?: ShippingAddressAuthFailureReason };
