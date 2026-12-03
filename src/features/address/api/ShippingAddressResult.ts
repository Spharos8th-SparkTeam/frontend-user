export const SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE =
    "로그인한 회원만 배송지를 관리할 수 있어요.";

export const SHIPPING_ADDRESS_LIMIT_EXCEEDED_MESSAGE =
    "배송지는 최대 10개까지 등록할 수 있어요.";

export const SHIPPING_ADDRESS_CREATE_RESULT_UNKNOWN_MESSAGE =
    "등록 결과를 확인하지 못했어요. 목록을 다시 불러온 뒤 확인해 주세요.";

export type ShippingAddressAuthFailureReason =
    | "expired"
    | "unauthorized"
    | "member_mismatch"
    | "limit_exceeded"
    | "result_unknown";

export type ShippingAddressActionResult<T = void> =
    | ({ ok: true } & (T extends void ? object : { data: T }))
    | { ok: false; message: string; reason?: ShippingAddressAuthFailureReason };
