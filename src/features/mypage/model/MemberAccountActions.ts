// 회원 서비스가 실제 비밀번호 저장·탈퇴·용도별 이메일 인증(PASSWORD_CHANGE|WITHDRAW)·
// 서버 증표 1회 소비를 제공하기 전에는 UI·API 모두 활성화하지 않는다.
// FE는 확인 API의 verificationToken만 쓰며, 활성화 전에 자체 증표를 발급하지 않는다.
export const MEMBER_ACCOUNT_ACTIONS_READY = false;

// 비밀번호 변경·탈퇴·이메일 인증 서버 액션이 공유하는 실패 사유
export type MemberAccountActionFailureReason =
    | "expired"
    | "member_mismatch"
    | "requires_reauth";

export const MEMBER_ACCOUNT_ACTIONS_MOCK_NOTICE =
    "목업 화면입니다. 회원 서비스에 비밀번호 저장·탈퇴·이메일 인증이 연동되면 이용할 수 있어요.";

export const MEMBER_ACCOUNT_ACTIONS_UNAVAILABLE_MESSAGE =
    "회원 서비스 연동 전입니다. 비밀번호 변경·탈퇴는 아직 이용할 수 없어요.";

export const MEMBER_EMAIL_VERIFICATION_UNAVAILABLE_MESSAGE =
    "이메일 인증은 회원 서비스에서 용도별 발송·확인을 지원한 뒤 이용할 수 있어요.";
