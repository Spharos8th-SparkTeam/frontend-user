"use server";

import { clearNextAuthSession } from "@/features/auth/api/GoogleAuth";
import { readGoogleAuthJwtClaims } from "@/features/auth/api/GoogleAuthJwt";
import {
    clearGoogleSocialPending,
    readGoogleSocialPending,
    readGoogleSocialPendingView,
    type GoogleSocialPendingPayload,
} from "@/features/auth/api/GoogleSocialPending";
import {
    GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE,
    isGoogleSocialAuthEnabled,
} from "@/features/auth/api/GoogleAuthConfig";
import type { GoogleAuthAgreement } from "@/features/auth/api/GoogleAuthIntent";
import { signupWithGoogle } from "@/features/auth/api/SocialAuthApi";
import type { LoginMember } from "@/features/auth/api/LoginApi";
import { readNextPath } from "@/features/auth/model/MemberPath";
import {
    confirmSocialSignupCode,
    sendSocialSignupCode,
} from "@/features/auth/api/SignUpApi";

export type FinishGoogleSocialSignupResult =
    | { ok: true; member: LoginMember; next: string }
    | { ok: false; message: string; signupCompleted?: boolean };

const STALE_SIGNUP_REQUEST_MESSAGE =
    "Google 가입 정보가 다른 계정 시도와 섞였어요. 로그인 또는 회원가입에서 다시 시도해 주세요.";

async function readPendingGoogleIdToken(): Promise<string | undefined> {
    const google = await readGoogleAuthJwtClaims();
    const idToken = google?.idToken?.trim() ?? "";

    return idToken !== "" ? idToken : undefined;
}

async function resolveSignupEmail(input: {
    emailInputRequired: boolean;
    pendingEmail: string | null;
    formEmail?: string;
}): Promise<string | null> {
    // emailInputRequired가 아니면 화면 입력을 쓰지 않는다. 쿠키·Auth.js의 Google 이메일만 보낸다.
    if (!input.emailInputRequired) {
        if (input.pendingEmail?.trim()) {
            return input.pendingEmail.trim();
        }

        const google = await readGoogleAuthJwtClaims();
        const fromJwt = google?.email?.trim() ?? "";

        return fromJwt !== "" ? fromJwt : null;
    }

    const formEmail = input.formEmail?.trim() ?? "";

    if (formEmail !== "") {
        return formEmail;
    }

    return input.pendingEmail?.trim() ? input.pendingEmail.trim() : null;
}

function matchesPendingRequest(
    pending: GoogleSocialPendingPayload | undefined,
    signupRequestId: string | null | undefined,
): pending is GoogleSocialPendingPayload {
    const expected = signupRequestId?.trim() ?? "";

    return Boolean(pending && expected !== "" && pending.requestId === expected);
}

async function readMatchedPending(signupRequestId: string | null | undefined) {
    const pending = await readGoogleSocialPending();

    if (!matchesPendingRequest(pending, signupRequestId)) {
        return undefined;
    }

    return pending;
}

export async function getGoogleSocialSignupState() {
    if (!isGoogleSocialAuthEnabled()) {
        return {
            ok: false as const,
            message: GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE,
        };
    }

    const view = await readGoogleSocialPendingView();
    const idToken = await readPendingGoogleIdToken();

    if (!view || !idToken) {
        return {
            ok: false as const,
            message: "Google 가입 정보가 만료됐어요. 로그인 또는 회원가입에서 다시 시도해 주세요.",
        };
    }

    return {
        ok: true as const,
        ...view,
    };
}

export async function sendGoogleSocialSignupCode(input: {
    signupRequestId: string;
    email: string;
}) {
    const pending = await readMatchedPending(input.signupRequestId);

    if (!pending) {
        return {
            ok: false as const,
            message: STALE_SIGNUP_REQUEST_MESSAGE,
        };
    }

    if (!pending.emailVerificationRequired) {
        return {
            ok: false as const,
            message: "이 Google 계정은 별도 이메일 인증이 필요하지 않아요.",
        };
    }

    const target = await resolveSignupEmail({
        emailInputRequired: pending.emailInputRequired,
        pendingEmail: pending.email,
        formEmail: pending.emailInputRequired ? input.email : undefined,
    });

    if (!target) {
        return { ok: false as const, message: "이메일을 입력해 주세요." };
    }

    if (!pending.emailInputRequired && pending.email && pending.email !== target) {
        return {
            ok: false as const,
            message: "Google 계정 이메일과 다른 주소로는 인증할 수 없어요.",
        };
    }

    return sendSocialSignupCode(target);
}

export async function confirmGoogleSocialSignupCode(input: {
    signupRequestId: string;
    email: string;
    verificationCode: string;
}) {
    const pending = await readMatchedPending(input.signupRequestId);

    if (!pending) {
        return {
            ok: false as const,
            message: STALE_SIGNUP_REQUEST_MESSAGE,
        };
    }

    const target = await resolveSignupEmail({
        emailInputRequired: pending.emailInputRequired,
        pendingEmail: pending.email,
        formEmail: pending.emailInputRequired ? input.email : undefined,
    });

    if (!target) {
        return { ok: false as const, message: "이메일을 입력해 주세요." };
    }

    if (!pending.emailInputRequired && pending.email && pending.email !== target) {
        return {
            ok: false as const,
            message: "Google 계정 이메일과 다른 주소로는 인증할 수 없어요.",
        };
    }

    return confirmSocialSignupCode(target, input.verificationCode);
}

export async function finishGoogleSocialSignup(input: {
    signupRequestId: string;
    email?: string;
    verificationToken?: string;
    agreements: GoogleAuthAgreement[];
}): Promise<FinishGoogleSocialSignupResult> {
    if (!isGoogleSocialAuthEnabled()) {
        return { ok: false, message: GOOGLE_SOCIAL_AUTH_UNAVAILABLE_MESSAGE };
    }

    const pending = await readMatchedPending(input.signupRequestId);
    const idToken = await readPendingGoogleIdToken();

    if (!pending || !idToken) {
        return {
            ok: false,
            message: STALE_SIGNUP_REQUEST_MESSAGE,
        };
    }

    const agreements =
        input.agreements.length > 0
            ? input.agreements
            : pending.agreements.filter((item) => item.agreed);

    if (agreements.length === 0 || agreements.every((item) => !item.agreed)) {
        return { ok: false, message: "필수 약관에 동의해 주세요." };
    }

    // emailInputRequired가 아니면 화면 email을 무시하고 쿠키(Google) 이메일만 쓴다.
    const email = await resolveSignupEmail({
        emailInputRequired: pending.emailInputRequired,
        pendingEmail: pending.email,
        formEmail: pending.emailInputRequired ? input.email : undefined,
    });
    const verificationToken = input.verificationToken?.trim() || null;

    if (pending.emailVerificationRequired && !verificationToken) {
        return { ok: false, message: "이메일 인증을 완료해 주세요." };
    }

    if ((pending.emailInputRequired || pending.emailVerificationRequired) && !email) {
        return { ok: false, message: "이메일을 입력해 주세요." };
    }

    const result = await signupWithGoogle({
        idToken,
        email,
        verificationToken,
        agreements,
    });

    if (result.ok) {
        await clearGoogleSocialPending();
        await clearNextAuthSession();
        return {
            ok: true,
            member: result.member,
            next: readNextPath(pending.next),
        };
    }

    if ("signupCompleted" in result && result.signupCompleted) {
        await clearGoogleSocialPending();
        await clearNextAuthSession();
        return {
            ok: false,
            signupCompleted: true,
            message: result.message,
        };
    }

    return { ok: false, message: result.message };
}
