"use server";

// 클라이언트에서 호출하는 세션 액션만 노출한다. setAuthSession은 server-only 모듈에 둔다.
import {
    clearAuthSession as clearAuthSessionCookie,
    setDemoMemberSession as setDemoMemberSessionCookie,
} from "@/features/auth/api/AuthSessionCookie";

export async function clearAuthSession(): Promise<void> {
    await clearAuthSessionCookie();
}

export async function setDemoMemberSession(memberId: string): Promise<void> {
    await setDemoMemberSessionCookie(memberId);
}
