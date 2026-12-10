"use server";

import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import { readNextPath } from "@/features/auth/model/MemberPath";

const GOOGLE_SOCIAL_PENDING_COOKIE = "respark-google-social-pending";
const PENDING_MAX_AGE_SECONDS = 10 * 60;

export type GoogleSocialPendingPayload = {
    // 탭이 바뀌어도 같은 OAuth 요청인지 확인한다.
    requestId: string;
    // idToken은 쿠키에 넣지 않는다. Auth.js 암호화 JWT에 두고 가입 완료 시 읽는다.
    email: string | null;
    emailInputRequired: boolean;
    emailVerificationRequired: boolean;
    next: string;
    // signup 의도에서 이미 받은 약관. login→가입 유도면 비어 있고 화면에서 다시 받는다.
    agreements: Array<{ termsId: string; agreed: boolean }>;
};

const PENDING_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: PENDING_MAX_AGE_SECONDS,
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function toAgreements(
    value: unknown,
): Array<{ termsId: string; agreed: boolean }> {
    if (!Array.isArray(value)) {
        return [];
    }

    const agreements: Array<{ termsId: string; agreed: boolean }> = [];

    for (const item of value) {
        if (!isRecord(item) || typeof item.termsId !== "string" || item.termsId.trim() === "") {
            continue;
        }

        agreements.push({
            termsId: item.termsId.trim(),
            agreed: item.agreed === true,
        });
    }

    return agreements;
}

function parsePending(raw: string | undefined): GoogleSocialPendingPayload | undefined {
    if (!raw) {
        return undefined;
    }

    try {
        const parsed = JSON.parse(raw) as unknown;

        if (
            !isRecord(parsed) ||
            typeof parsed.requestId !== "string" ||
            parsed.requestId.trim() === "" ||
            typeof parsed.emailInputRequired !== "boolean" ||
            typeof parsed.emailVerificationRequired !== "boolean"
        ) {
            return undefined;
        }

        // 예전 쿠키에 idToken이 있어도 무시한다. 길면 쿠키 한도(~4KB)를 넘긴다.
        const email =
            typeof parsed.email === "string" && parsed.email.trim() !== ""
                ? parsed.email.trim()
                : null;

        return {
            requestId: parsed.requestId.trim(),
            email,
            emailInputRequired: parsed.emailInputRequired,
            emailVerificationRequired: parsed.emailVerificationRequired,
            next: readNextPath(typeof parsed.next === "string" ? parsed.next : null),
            agreements: toAgreements(parsed.agreements),
        };
    } catch {
        return undefined;
    }
}

export async function saveGoogleSocialPending(
    input: Omit<GoogleSocialPendingPayload, "requestId"> & { requestId?: string },
): Promise<string> {
    const jar = await cookies();
    const requestId = input.requestId?.trim() || randomUUID();
    const payload: GoogleSocialPendingPayload = {
        requestId,
        email: input.email?.trim() ? input.email.trim() : null,
        emailInputRequired: input.emailInputRequired,
        emailVerificationRequired: input.emailVerificationRequired,
        next: readNextPath(input.next),
        agreements: input.agreements,
    };

    jar.set(GOOGLE_SOCIAL_PENDING_COOKIE, JSON.stringify(payload), PENDING_COOKIE_OPTIONS);

    return requestId;
}

export async function readGoogleSocialPending(): Promise<GoogleSocialPendingPayload | undefined> {
    const jar = await cookies();

    return parsePending(jar.get(GOOGLE_SOCIAL_PENDING_COOKIE)?.value);
}

export async function clearGoogleSocialPending(): Promise<void> {
    const jar = await cookies();
    jar.delete(GOOGLE_SOCIAL_PENDING_COOKIE);
}

// 화면이 연 요청과 현재 쿠키 요청이 같은지 검사한다.
export function matchesGoogleSocialPendingRequest(
    pending: GoogleSocialPendingPayload | undefined,
    signupRequestId: string | null | undefined,
): pending is GoogleSocialPendingPayload {
    const expected = signupRequestId?.trim() ?? "";

    return Boolean(pending && expected !== "" && pending.requestId === expected);
}

// 클라이언트에 idToken을 노출하지 않고 화면 분기만 넘긴다.
export async function readGoogleSocialPendingView(): Promise<
    | {
          signupRequestId: string;
          email: string | null;
          emailInputRequired: boolean;
          emailVerificationRequired: boolean;
          hasAgreements: boolean;
          next: string;
      }
    | undefined
> {
    const pending = await readGoogleSocialPending();

    if (!pending) {
        return undefined;
    }

    return {
        signupRequestId: pending.requestId,
        email: pending.email,
        emailInputRequired: pending.emailInputRequired,
        emailVerificationRequired: pending.emailVerificationRequired,
        hasAgreements: pending.agreements.some((item) => item.agreed),
        next: pending.next,
    };
}
