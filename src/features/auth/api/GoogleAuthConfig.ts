// Google OAuth 클라이언트 값이 있을 때만 NextAuth Google 흐름을 연다.
export function isGoogleAuthConfigured(): boolean {
    const clientId = process.env.AUTH_GOOGLE_ID?.trim();
    const clientSecret = process.env.AUTH_GOOGLE_SECRET?.trim();
    const authSecret = process.env.AUTH_SECRET?.trim();

    return Boolean(clientId && clientSecret && authSecret);
}
