export const PAYOUT_ACCOUNT_AUTH_REQUIRED_MESSAGE =
    "로그인한 회원만 정산 계좌를 관리할 수 있어요.";

export type PayoutAccountAuthFailureReason =
    | "expired"
    | "unauthorized"
    | "member_mismatch"
    | "not_ready"
    | "unavailable"
    | "unregistered";

export type PayoutAccountActionResult<T = void> =
    | ({ ok: true } & (T extends void ? object : { data: T }))
    | {
          ok: false;
          message: string;
          reason?: PayoutAccountAuthFailureReason;
          code?: number;
      };
