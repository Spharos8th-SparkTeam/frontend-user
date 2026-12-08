// 비밀번호 변경: PASSWORD_CHANGE 이메일 인증 + PATCH /api/v1/auth/password
export const MEMBER_PASSWORD_CHANGE_READY = true;

// 탈퇴: WITHDRAW purpose·탈퇴 API 연동 전에는 UI·API를 열지 않는다.
export const MEMBER_ACCOUNT_ACTIONS_READY = false;

// 비밀번호 변경·탈퇴·이메일 인증 서버 액션이 공유하는 실패 사유
export type MemberAccountActionFailureReason =
    | "expired"
    | "member_mismatch"
    | "requires_reauth";

export const MEMBER_ACCOUNT_ACTIONS_MOCK_NOTICE =
    "목업 화면입니다. 회원 서비스에 비밀번호 저장·탈퇴·이메일 인증이 연동되면 이용할 수 있어요.";

export const MEMBER_PASSWORD_CHANGE_UNAVAILABLE_MESSAGE =
    "회원 서비스 연동 전입니다. 비밀번호 변경은 아직 이용할 수 없어요.";

export const MEMBER_ACCOUNT_ACTIONS_UNAVAILABLE_MESSAGE =
    "회원 서비스 연동 전입니다. 비밀번호 변경·탈퇴는 아직 이용할 수 없어요.";

export const MEMBER_EMAIL_VERIFICATION_UNAVAILABLE_MESSAGE =
    "이메일 인증은 회원 서비스에서 용도별 발송·확인을 지원한 뒤 이용할 수 있어요.";
