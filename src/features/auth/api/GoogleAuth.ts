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
import {
    clearGoogleSocialPending,
    saveGoogleSocialPending,
} from "@/features/auth/api/GoogleSocialPending";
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
          needsSocialSignup?: boolean;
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

export async function clearNextAuthSession(): Promise<void> {
    // Respark JWT 세션만 쓰고, NextAuth 세션은 교환 후 정리한다.
    // 소셜 가입 이어하기에서는 idToken이 Auth.js JWT에 남아 있어야 하므로 호출 시점을 늦춘다.
    try {
        await signOut({ redirect: false });
    } catch {
        // NextAuth 세션 정리 실패는 Respark 로그인 결과와 분리한다.
    }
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
    // 가입 이어하기에서는 Auth.js JWT의 idToken을 쓰므로 NextAuth 세션을 유지한다.
    let keepNextAuthSession = false;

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
        const email = google?.email?.trim() ?? "";
        const idToken = google?.idToken?.trim() ?? "";

        // providerUserId는 화면·디버그용이다. 회원 서비스는 idToken의 sub만 인증 근거로 쓴다.
        if (idToken === "") {
            return {
                ok: false,
                message: "Google 인증에 실패했어요. 다시 시도해 주세요.",
                next: failureRedirectPath(intentPayload.intent, savedNext),
                intent: intentPayload.intent,
            };
        }

        // 가입·로그인 모두 먼저 소셜 로그인을 시도한다. 미연결이면 4106으로 가입 분기를 탄다.
        const loginResult = await loginWithGoogle({
            idToken,
            email: email !== "" ? email : undefined,
        });

        if (loginResult.ok) {
            await clearGoogleSocialPending();
            return {
                ok: true,
                member: loginResult.member,
                next: readNextPath(savedNext),
                intent: intentPayload.intent,
            };
        }

        if (!("signupRequired" in loginResult) || !loginResult.signupRequired) {
            if ("signupCompleted" in loginResult && loginResult.signupCompleted) {
                return {
                    ok: false,
                    signupCompleted: true,
                    message: loginResult.message,
                    next: "/login",
                    intent: intentPayload.intent,
                };
            }

            return {
                ok: false,
                message: loginResult.message,
                next: failureRedirectPath(intentPayload.intent, savedNext),
                intent: intentPayload.intent,
            };
        }

        const agreements = intentPayload.agreements;
        const canSignupNow =
            intentPayload.intent === "signup" &&
            agreements.length > 0 &&
            !loginResult.emailVerificationRequired &&
            !loginResult.emailInputRequired;

        if (canSignupNow) {
            // emailInputRequired가 아니면 화면 입력이 아니라 Google 이메일만 보낸다.
            const signupEmail = loginResult.emailInputRequired
                ? loginResult.email
                : email !== ""
                  ? email
                  : loginResult.email;
            const signupResult = await signupWithGoogle({
                idToken,
                email: signupEmail,
                agreements,
            });

            if (signupResult.ok) {
                await clearGoogleSocialPending();
                return {
                    ok: true,
                    member: signupResult.member,
                    next: readNextPath(savedNext),
                    intent: intentPayload.intent,
                };
            }

            if ("signupCompleted" in signupResult && signupResult.signupCompleted) {
                return {
                    ok: false,
                    signupCompleted: true,
                    message: signupResult.message,
                    next: "/login",
                    intent: intentPayload.intent,
                };
            }

            return {
                ok: false,
                message: signupResult.message,
                next: failureRedirectPath(intentPayload.intent, savedNext),
                intent: intentPayload.intent,
            };
        }

        // pending 쿠키에는 분기·이메일·requestId만 둔다. idToken은 Auth.js JWT에 유지한다.
        const pendingEmail = loginResult.emailInputRequired
            ? loginResult.email
            : email !== ""
              ? email
              : loginResult.email;
        const signupRequestId = await saveGoogleSocialPending({
            email: pendingEmail,
            emailInputRequired: loginResult.emailInputRequired,
            emailVerificationRequired: loginResult.emailVerificationRequired,
            next: savedNext,
            agreements,
        });
        keepNextAuthSession = true;

        return {
            ok: false,
            needsSocialSignup: true,
            message: loginResult.message,
            next: withSearchParams("/auth/social/signup", {
                signupRequestId,
            }),
            intent: intentPayload.intent,
        };
    } finally {
        await clearGoogleAuthIntent(requestId);

        if (!keepNextAuthSession) {
            await clearNextAuthSession();
        }
    }
}
