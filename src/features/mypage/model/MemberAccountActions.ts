// 비밀번호 변경: PASSWORD_CHANGE 이메일 인증 + PATCH /api/v1/auth/password
export const MEMBER_PASSWORD_CHANGE_READY = true;

// 탈퇴: WITHDRAW 이메일 인증 + DELETE /api/v1/users/{userId}
export const MEMBER_ACCOUNT_ACTIONS_READY = true;

// 비밀번호 변경·탈퇴·이메일 인증 서버 액션이 공유하는 실패 사유
export type MemberAccountActionFailureReason = "expired" | "member_mismatch" | "requires_reauth";

export const MEMBER_ACCOUNT_ACTIONS_MOCK_NOTICE = "지금은 이 기능을 이용할 수 없어요.";

export const MEMBER_PASSWORD_CHANGE_UNAVAILABLE_MESSAGE = "지금은 비밀번호를 변경할 수 없어요.";

export const MEMBER_ACCOUNT_ACTIONS_UNAVAILABLE_MESSAGE = "지금은 회원 탈퇴를 진행할 수 없어요.";

export const MEMBER_EMAIL_VERIFICATION_UNAVAILABLE_MESSAGE =
    "지금은 이메일 인증을 이용할 수 없어요.";
