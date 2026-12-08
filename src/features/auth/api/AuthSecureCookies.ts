import "server-only";

// Auth.js 발급(useSecureCookies)과 getToken(secureCookie)이 같은 기준을 쓰게 한다.
// Auth.js 기본값은 인증 URL의 HTTPS 여부이고, NODE_ENV만 보면 HTTPS 개발에서 어긋난다.
export function readAuthSecureCookies(): boolean {
    const authUrl =
        process.env.AUTH_URL?.trim() ||
        process.env.NEXTAUTH_URL?.trim() ||
        "";

    if (authUrl.startsWith("https://")) {
        return true;
    }

    if (authUrl.startsWith("http://")) {
        return false;
    }

    return process.env.NODE_ENV === "production";
}
