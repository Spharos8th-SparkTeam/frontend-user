"use server";

import {
    clearAuthSession,
    readAuthAccessToken,
    readAuthMemberSession,
} from "@/features/auth/api/AuthSessionCookie";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";

export async function requireUserAuth(): Promise<{
    authorization: string;
    memberId: string;
}> {
    const session = await readAuthMemberSession();

    if (!session.ok) {
        if (session.reason === "expired") {
            await clearAuthSession();
            throw new Error(AUTH_SESSION_EXPIRED_MESSAGE);
        }

        throw new Error("로그인이 필요합니다.");
    }

    const authorization = await readAuthAccessToken();

    if (!authorization) {
        throw new Error("로그인이 필요합니다.");
    }

    return { authorization, memberId: session.memberId };
}
