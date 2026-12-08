// 회원 서비스가 Google 증표 검증·계정 저장·JWT 발급을 연 뒤에만 true로 켠다.
// 현재 develop 스텁은 Bearer 필수·미저장·Authorization 미발급이라 켜면 401이 난다.
export const GOOGLE_SOCIAL_AUTH_READY = false;

export const GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE =
    "Google 가입·로그인은 회원 서비스 소셜 인증이 연동된 뒤 이용할 수 있어요.";

// Google OAuth 클라이언트 값이 있을 때만 NextAuth Google 흐름을 연다.
export function isGoogleAuthConfigured(): boolean {
    const clientId = process.env.AUTH_GOOGLE_ID?.trim();
    const clientSecret = process.env.AUTH_GOOGLE_SECRET?.trim();
    const authSecret = process.env.AUTH_SECRET?.trim();

    return Boolean(clientId && clientSecret && authSecret);
}

// 환경변수와 회원 서비스 준비가 모두 되었을 때만 실 Google 인증을 시작한다.
export function isGoogleSocialAuthEnabled(): boolean {
    return GOOGLE_SOCIAL_AUTH_READY && isGoogleAuthConfigured();
}
