// 회원 서비스 Google 증표 검증·계정 저장·JWT 발급(backend-user #32)과 맞춘다.
// AUTH_GOOGLE_*가 배포에 있어도 이 플래그가 true인 순간 소셜 API를 호출한다.
// 선행 배포 후에만 true로 켠다:
// 1) backend-user #32 (소셜 로그인·가입)
// 2) member-social-account SQL
// 3) GOOGLE_CLIENT_ID === 프론트 AUTH_GOOGLE_ID
// 4) Gateway가 POST /api/v1/auth/social/login · /social/signup 공개
// 그 전에 열면 Google 버튼이 401로 실패한다.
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
