"use server";

// 소셜 가입·로그인은 회원 서비스가 CORS를 열지 않으므로 서버에서만 호출한다.
// backend-user feature/31-googleSocialAuth: idToken만 인증 근거로 쓰고 providerUserId·nickname은 받지 않는다.

import { setAuthSession } from "@/features/auth/api/AuthSessionCookie";
import {
    GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE,
    isGoogleSocialAuthEnabled,
} from "@/features/auth/api/GoogleAuthConfig";
import type { GoogleAuthAgreement } from "@/features/auth/api/GoogleAuthIntent";
import {
    isRecord,
    readUserApiErrorBody,
    readUuidString,
    requestUserApi,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import type { LoginMember } from "@/features/auth/api/LoginApi";

export type SocialSignupRequired = {
    email: string | null;
    emailInputRequired: boolean;
    emailVerificationRequired: boolean;
};

export type SocialAuthResult =
    | { ok: true; member: LoginMember }
    | { ok: false; message: string; signupCompleted?: boolean }
    | ({ ok: false; signupRequired: true; message: string } & SocialSignupRequired);

const GOOGLE_PROVIDER = "GOOGLE";
const SOCIAL_SIGNUP_REQUIRED_CODE = 4106;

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

function toSignupRequired(
    body: Awaited<ReturnType<typeof readUserApiErrorBody>>,
    fallbackMessage: string,
): Extract<SocialAuthResult, { signupRequired: true }> {
    return {
        ok: false,
        signupRequired: true,
        message: body?.message?.trim() || fallbackMessage,
        email: body?.email === undefined ? null : body.email,
        emailInputRequired: body?.emailInputRequired === true,
        emailVerificationRequired: body?.emailVerificationRequired === true,
    };
}

export async function signupWithGoogle(input: {
    idToken: string;
    email?: string | null;
    verificationToken?: string | null;
    agreements: GoogleAuthAgreement[];
}): Promise<SocialAuthResult> {
    if (!isGoogleSocialAuthEnabled()) {
        return { ok: false, message: GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE };
    }

    const idToken = input.idToken.trim();
    const email = input.email?.trim() ?? "";
    const verificationToken = input.verificationToken?.trim() ?? "";

    if (idToken === "") {
        return { ok: false, message: "Google 계정 정보가 없습니다." };
    }

    if (input.agreements.length === 0) {
        return { ok: false, message: "필수 약관에 동의해 주세요." };
    }

    try {
        // 가입 201은 계정만 만든다. 토큰은 이어지는 소셜 로그인에서 받는다.
        // nickname·providerUserId는 서버가 idToken에서 처리하므로 보내지 않는다.
        await requestUserApi("/api/v1/auth/social/signup", {
            method: "POST",
            body: JSON.stringify({
                provider: GOOGLE_PROVIDER,
                idToken,
                ...(email !== "" ? { email } : {}),
                ...(verificationToken !== "" ? { verificationToken } : {}),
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
        idToken,
        email: email !== "" ? email : undefined,
    });

    if (loginResult.ok) {
        return loginResult;
    }

    if ("signupRequired" in loginResult && loginResult.signupRequired) {
        return {
            ok: false,
            signupCompleted: true,
            message: `가입은 완료됐어요. Google로 로그인해 주세요. ${loginResult.message}`,
        };
    }

    // 계정은 이미 생겼으므로 가입 화면으로 되돌리지 않고 로그인 재시도를 안내한다.
    return {
        ok: false,
        signupCompleted: true,
        message: `가입은 완료됐어요. Google로 로그인해 주세요. ${loginResult.message}`,
    };
}

export async function loginWithGoogle(input: {
    idToken: string;
    email?: string;
}): Promise<SocialAuthResult> {
    if (!isGoogleSocialAuthEnabled()) {
        return { ok: false, message: GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE };
    }

    const idToken = input.idToken.trim();

    if (idToken === "") {
        return { ok: false, message: "Google 계정 정보가 없습니다." };
    }

    try {
        const response = await requestUserApiResponse("/api/v1/auth/social/login", {
            method: "POST",
            body: JSON.stringify({
                provider: GOOGLE_PROVIDER,
                idToken,
            }),
        });

        if (!response.ok) {
            const detail = await readUserApiErrorBody(response);

            if (response.status === 401 && detail?.code === SOCIAL_SIGNUP_REQUIRED_CODE) {
                return toSignupRequired(detail, "소셜 회원가입이 필요합니다.");
            }

            return {
                ok: false,
                message: detail?.message ?? `회원 서비스 응답 ${response.status}. /api/v1/auth/social/login`,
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
