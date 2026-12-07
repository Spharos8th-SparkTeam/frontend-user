"use server";

import { startGoogleAuth } from "@/features/auth/api/GoogleAuth";
import {
    GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE,
    isGoogleAuthConfigured,
    isGoogleSocialAuthEnabled,
} from "@/features/auth/api/GoogleAuthConfig";
import type { GoogleAuthAgreement } from "@/features/auth/api/GoogleAuthIntent";

export type BeginGoogleLoginResult =
    | { mode: "demo" }
    | { mode: "error"; message: string };

export type BeginGoogleSignupResult = { mode: "error"; message: string };

function isDemoAuthEnabled(): boolean {
    if (process.env.NODE_ENV === "production") {
        return false;
    }

    return process.env.ALLOW_DEMO_AUTH === "true";
}

// 회원 서비스 Google 연동이 준비되면 redirect 한다. 아니면 로컬 데모 로그인으로 넘긴다.
export async function beginGoogleLogin(next?: string): Promise<BeginGoogleLoginResult> {
    if (isGoogleSocialAuthEnabled()) {
        await startGoogleAuth({
            intent: "login",
            next,
        });
    }

    if (isDemoAuthEnabled()) {
        return { mode: "demo" };
    }

    if (!isGoogleAuthConfigured()) {
        return {
            mode: "error",
            message:
                "Google 로그인 환경변수가 없습니다. AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET을 설정해 주세요.",
        };
    }

    return {
        mode: "error",
        message: GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE,
    };
}

// 회원가입은 데모로 우회하지 않는다. 회원 서비스가 준비되기 전에는 안내만 반환한다.
export async function beginGoogleSignup(input: {
    agreements: GoogleAuthAgreement[];
}): Promise<BeginGoogleSignupResult> {
    if (!isGoogleSocialAuthEnabled()) {
        if (!isGoogleAuthConfigured()) {
            return {
                mode: "error",
                message:
                    "Google 회원가입 환경변수가 없습니다. AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET을 설정해 주세요.",
            };
        }

        return {
            mode: "error",
            message: GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE,
        };
    }

    await startGoogleAuth({
        intent: "signup",
        agreements: input.agreements,
        next: "/",
    });

    return {
        mode: "error",
        message: "Google 인증을 시작하지 못했습니다. 다시 시도해 주세요.",
    };
}
