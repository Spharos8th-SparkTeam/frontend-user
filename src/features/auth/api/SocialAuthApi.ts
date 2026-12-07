"use server";

// 소셜 가입·로그인은 회원 서비스가 CORS를 열지 않으므로 서버에서만 호출한다.
// Google 증표 검증·계정 저장·JWT 발급이 배포되기 전에는 GOOGLE_SOCIAL_AUTH_READY로 막는다.

import { setAuthSession } from "@/features/auth/api/AuthSessionCookie";
import {
    GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE,
    isGoogleSocialAuthEnabled,
} from "@/features/auth/api/GoogleAuthConfig";
import type { GoogleAuthAgreement } from "@/features/auth/api/GoogleAuthIntent";
import {
    isRecord,
    readUserApiErrorMessage,
    readUuidString,
    requestUserApi,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import type { LoginMember } from "@/features/auth/api/LoginApi";

export type SocialAuthResult =
    | { ok: true; member: LoginMember }
    | { ok: false; message: string; signupCompleted?: boolean };

const GOOGLE_PROVIDER = "GOOGLE";

function readAuthorization(value: string | null): string | undefined {
    const authorization = value?.trim();

    if (!authorization || !authorization.toLowerCase().startsWith("bearer ")) {
        return undefined;
    }

    const token = authorization.slice("Bearer ".length).trim();

    if (token === "") {
        return undefined;
    }

    return `Bearer ${token}`;
}

function toLoginMember(value: unknown, fallbackEmail: string): LoginMember | undefined {
    if (!isRecord(value)) {
        return undefined;
    }

    const memberId = readUuidString(value.userId);

    if (!memberId) {
        return undefined;
    }

    const email =
        typeof value.email === "string" && value.email.trim() !== ""
            ? value.email.trim()
            : fallbackEmail;
    // 화면 표시용 name은 회원 서비스 nickname만 쓴다. Google display name은 쓰지 않는다.
    const name =
        typeof value.nickname === "string" && value.nickname.trim() !== ""
            ? value.nickname.trim()
            : email;

    if (email === "") {
        return undefined;
    }

    return {
        email,
        name,
        memberId,
    };
}

// TODO: 백엔드가 소셜 가입 닉네임을 서버에서 자동 생성하면 nickname 전송을 제거한다 (#89).
function nicknameFromEmail(email: string): string {
    const local = email.split("@")[0]?.trim() ?? "";

    if (local !== "") {
        return local.slice(0, 30);
    }

    return "google-user";
}

export async function signupWithGoogle(input: {
    providerUserId: string;
    email: string;
    idToken: string;
    agreements: GoogleAuthAgreement[];
}): Promise<SocialAuthResult> {
    if (!isGoogleSocialAuthEnabled()) {
        return { ok: false, message: GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE };
    }

    const email = input.email.trim();
    const providerUserId = input.providerUserId.trim();
    const idToken = input.idToken.trim();

    if (providerUserId === "" || email === "" || idToken === "") {
        return { ok: false, message: "Google 계정 정보가 없습니다." };
    }

    if (input.agreements.length === 0) {
        return { ok: false, message: "필수 약관에 동의해 주세요." };
    }

    try {
        // 가입 201은 계정만 만든다. 토큰은 이어지는 소셜 로그인에서 받는다.
        await requestUserApi("/api/v1/auth/social/signup", {
            method: "POST",
            body: JSON.stringify({
                provider: GOOGLE_PROVIDER,
                providerUserId,
                idToken,
                email,
                nickname: nicknameFromEmail(email),
                preferredLanguage: "ko",
                agreements: input.agreements,
            }),
        });
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "Google 회원가입에 실패했습니다. 다시 시도해 주세요.",
        };
    }

    const loginResult = await loginWithGoogle({
        providerUserId,
        idToken,
        email,
    });

    if (loginResult.ok) {
        return loginResult;
    }

    // 계정은 이미 생겼으므로 가입 화면으로 되돌리지 않고 로그인 재시도를 안내한다.
    return {
        ok: false,
        signupCompleted: true,
        message: `가입은 완료됐어요. Google로 로그인해 주세요. ${loginResult.message}`,
    };
}

export async function loginWithGoogle(input: {
    providerUserId: string;
    idToken: string;
    email?: string;
}): Promise<SocialAuthResult> {
    if (!isGoogleSocialAuthEnabled()) {
        return { ok: false, message: GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE };
    }

    const providerUserId = input.providerUserId.trim();
    const idToken = input.idToken.trim();

    if (providerUserId === "" || idToken === "") {
        return { ok: false, message: "Google 계정 정보가 없습니다." };
    }

    try {
        const response = await requestUserApiResponse("/api/v1/auth/social/login", {
            method: "POST",
            body: JSON.stringify({
                provider: GOOGLE_PROVIDER,
                providerUserId,
                idToken,
            }),
        });

        if (!response.ok) {
            const detail = await readUserApiErrorMessage(response);

            return {
                ok: false,
                message: detail ?? `회원 서비스 응답 ${response.status}. /api/v1/auth/social/login`,
            };
        }

        const authorization = readAuthorization(response.headers.get("Authorization"));

        if (!authorization) {
            return {
                ok: false,
                message:
                    "소셜 로그인 응답에 액세스 토큰이 없습니다. 백엔드 JWT 발급 연동을 확인해 주세요.",
            };
        }

        const text = await response.text();
        const body = text.trim() === "" ? undefined : (JSON.parse(text) as unknown);
        const member = toLoginMember(body, input.email?.trim() ?? "");

        if (!member) {
            return { ok: false, message: "소셜 로그인 응답 형식이 다릅니다." };
        }

        await setAuthSession(authorization, member.memberId);

        return { ok: true, member };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "Google 로그인에 실패했습니다. 다시 시도해 주세요.",
        };
    }
}
