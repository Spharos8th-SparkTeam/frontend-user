"use server";

import { signIn, signOut } from "@/auth";
import {
    GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE,
    isGoogleAuthConfigured,
    isGoogleSocialAuthEnabled,
} from "@/features/auth/api/GoogleAuthConfig";
import {
    clearGoogleAuthIntent,
    readGoogleAuthIntent,
    saveGoogleAuthIntent,
    type GoogleAuthAgreement,
    type GoogleAuthIntent,
} from "@/features/auth/api/GoogleAuthIntent";
import { readGoogleAuthJwtClaims } from "@/features/auth/api/GoogleAuthJwt";
import { loginWithGoogle, signupWithGoogle } from "@/features/auth/api/SocialAuthApi";
import type { LoginMember } from "@/features/auth/api/LoginApi";
import { readNextPath, withSearchParams } from "@/features/auth/model/MemberPath";

export type GoogleAuthCompleteResult =
    | { ok: true; member: LoginMember; next: string; intent: GoogleAuthIntent }
    | {
          ok: false;
          message: string;
          next: string;
          intent?: GoogleAuthIntent;
          signupCompleted?: boolean;
      };

export async function startGoogleAuth(input: {
    intent: GoogleAuthIntent;
    next?: string;
    agreements?: GoogleAuthAgreement[];
}): Promise<void> {
    if (!isGoogleSocialAuthEnabled()) {
        if (!isGoogleAuthConfigured()) {
            throw new Error(
                "Google 로그인 환경변수가 없습니다. AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET을 설정해 주세요.",
            );
        }

        throw new Error(GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE);
    }

    if (input.intent === "signup" && (input.agreements?.length ?? 0) === 0) {
        throw new Error("필수 약관에 동의해 주세요.");
    }

    const requestId = await saveGoogleAuthIntent({
        intent: input.intent,
        next: input.next,
        agreements: input.agreements,
    });

    await signIn("google", {
        redirectTo: `/auth/social/complete?oauthRequestId=${encodeURIComponent(requestId)}`,
    });
}

function failureRedirectPath(intent: GoogleAuthIntent, savedNext: string): string {
    if (intent === "signup") {
        return "/signup";
    }

    const resumeNext = readNextPath(savedNext);

    if (resumeNext === "/" || resumeNext === "/login" || resumeNext.startsWith("/login?")) {
        return "/login";
    }

    return withSearchParams("/login", { next: resumeNext });
}

export async function completeGoogleAuth(
    oauthRequestId?: string | null,
): Promise<GoogleAuthCompleteResult> {
    const expectedRequestId = oauthRequestId?.trim() ?? "";

    // 요청 ID 없음·불일치면 try/finally에 들어가기 전에 반환한다.
    // 늦게 도착한 옛 콜백이 새 탭의 intent 쿠키와 NextAuth 세션을 지우지 않게 한다.
    if (expectedRequestId === "") {
        return {
            ok: false,
            message: "Google 인증 요청 정보가 만료되었거나 다른 요청과 섞였어요. 다시 시도해 주세요.",
            next: "/login",
        };
    }

    const intentPayload = await readGoogleAuthIntent(expectedRequestId);

    if (!intentPayload) {
        return {
            ok: false,
            message: "Google 인증 요청 정보가 만료되었거나 다른 요청과 섞였어요. 다시 시도해 주세요.",
            next: "/login",
        };
    }

    const savedNext = intentPayload.next;
    const requestId = intentPayload.requestId;

    try {
        if (!isGoogleSocialAuthEnabled()) {
            return {
                ok: false,
                message: GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE,
                next: failureRedirectPath(intentPayload.intent, savedNext),
                intent: intentPayload.intent,
            };
        }

        const google = await readGoogleAuthJwtClaims();
        const providerUserId = google?.providerUserId?.trim() ?? "";
        const email = google?.email?.trim() ?? "";
        const idToken = google?.idToken?.trim() ?? "";

        if (providerUserId === "" || idToken === "") {
            return {
                ok: false,
                message: "Google 인증에 실패했어요. 다시 시도해 주세요.",
                next: failureRedirectPath(intentPayload.intent, savedNext),
                intent: intentPayload.intent,
            };
        }

        const result =
            intentPayload.intent === "signup"
                ? await signupWithGoogle({
                      providerUserId,
                      email,
                      idToken,
                      agreements: intentPayload.agreements,
                  })
                : await loginWithGoogle({
                      providerUserId,
                      idToken,
                      email,
                  });

        if (!result.ok) {
            if (result.signupCompleted) {
                return {
                    ok: false,
                    signupCompleted: true,
                    message: result.message,
                    next: "/login",
                    intent: intentPayload.intent,
                };
            }

            return {
                ok: false,
                message: result.message,
                next: failureRedirectPath(intentPayload.intent, savedNext),
                intent: intentPayload.intent,
            };
        }

        return {
            ok: true,
            member: result.member,
            next: readNextPath(savedNext),
            intent: intentPayload.intent,
        };
    } finally {
        await clearGoogleAuthIntent(requestId);

        // Respark JWT 세션만 쓰고, NextAuth 세션은 교환 후 정리한다.
        try {
            await signOut({ redirect: false });
        } catch {
            // NextAuth 세션 정리 실패는 Respark 로그인 결과와 분리한다.
        }
    }
}
