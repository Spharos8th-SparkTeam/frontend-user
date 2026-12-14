import "server-only";

import { getToken } from "next-auth/jwt";
import { cookies } from "next/headers";
import { readAuthSecureCookies } from "@/features/auth/api/AuthSecureCookies";

export type GoogleAuthJwtClaims = {
    providerUserId?: string;
    idToken?: string;
    email?: string;
};

// 공개 session에는 idToken을 넣지 않는다. 암호화된 Auth.js JWT에서만 읽는다.
// Server Action으로 노출하지 않고 completeGoogleAuth 등 서버 내부에서만 호출한다.
export async function readGoogleAuthJwtClaims(): Promise<GoogleAuthJwtClaims | undefined> {
    const secret = process.env.AUTH_SECRET?.trim();

    if (!secret) {
        return undefined;
    }

    const jar = await cookies();
    const cookieHeader = jar
        .getAll()
        .map((cookie) => `${cookie.name}=${cookie.value}`)
        .join("; ");

    if (cookieHeader === "") {
        return undefined;
    }

    const secureCookie = readAuthSecureCookies();
    const token = await getToken({
        req: {
            headers: {
                cookie: cookieHeader,
            },
        },
        secret,
        secureCookie,
    });

    if (!token) {
        return undefined;
    }

    return {
        providerUserId:
            typeof token.googleProviderUserId === "string"
                ? token.googleProviderUserId
                : undefined,
        idToken: typeof token.googleIdToken === "string" ? token.googleIdToken : undefined,
        email: typeof token.googleEmail === "string" ? token.googleEmail : undefined,
    };
}
