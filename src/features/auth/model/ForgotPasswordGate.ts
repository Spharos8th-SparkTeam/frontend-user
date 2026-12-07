// 회원 서비스가 재설정 전용 증표를 발급·검증·1회 소진할 때까지
// 실제 POST /api/v1/auth/password/reset 은 호출하지 않는다.
// FORGOT_PASSWORD_RESET_ENABLED 만으로는 스텁 인증 결과가 전달되지 않아 부족하다.
export const FORGOT_PASSWORD_SERVER_PROOF_READY = false;

export function canCallForgotPasswordResetApi(): boolean {
    return (
        FORGOT_PASSWORD_SERVER_PROOF_READY &&
        process.env.FORGOT_PASSWORD_RESET_ENABLED === "true"
    );
}
