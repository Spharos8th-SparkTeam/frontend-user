"use server";

import { randomUUID } from "crypto";
import { cookies } from "next/headers";
import { readNextPath } from "@/features/auth/model/MemberPath";

const GOOGLE_AUTH_INTENT_COOKIE = "respark-google-auth-intent";
const INTENT_MAX_AGE_SECONDS = 10 * 60;

export type GoogleAuthIntent = "login" | "signup";

export type GoogleAuthAgreement = {
    termsId: string;
    agreed: boolean;
};

export type GoogleAuthIntentPayload = {
    requestId: string;
    intent: GoogleAuthIntent;
    next: string;
    agreements: GoogleAuthAgreement[];
};

const INTENT_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: INTENT_MAX_AGE_SECONDS,
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function toAgreements(value: unknown): GoogleAuthAgreement[] {
    if (!Array.isArray(value)) {
        return [];
    }

    const agreements: GoogleAuthAgreement[] = [];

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

function parseIntentPayload(raw: string | undefined): GoogleAuthIntentPayload | undefined {
    if (!raw) {
        return undefined;
    }

    try {
        const parsed = JSON.parse(raw) as unknown;

        if (
            !isRecord(parsed) ||
            typeof parsed.requestId !== "string" ||
            parsed.requestId.trim() === "" ||
            (parsed.intent !== "login" && parsed.intent !== "signup")
        ) {
            return undefined;
        }

        return {
            requestId: parsed.requestId.trim(),
            intent: parsed.intent,
            next: readNextPath(typeof parsed.next === "string" ? parsed.next : null),
            agreements: toAgreements(parsed.agreements),
        };
    } catch {
        return undefined;
    }
}

// OAuth 요청마다 requestId를 만들고, 콜백에서도 같은 값일 때만 의도를 적용한다.
export async function saveGoogleAuthIntent(input: {
    intent: GoogleAuthIntent;
    next?: string;
    agreements?: GoogleAuthAgreement[];
}): Promise<string> {
    const requestId = randomUUID();
    const payload: GoogleAuthIntentPayload = {
        requestId,
        intent: input.intent,
        next: readNextPath(input.next ?? null),
        agreements: input.agreements ?? [],
    };
    const jar = await cookies();

    jar.set(GOOGLE_AUTH_INTENT_COOKIE, JSON.stringify(payload), INTENT_COOKIE_OPTIONS);

    return requestId;
}

export async function readGoogleAuthIntent(
    requestId: string | null | undefined,
): Promise<GoogleAuthIntentPayload | undefined> {
    const expectedRequestId = requestId?.trim() ?? "";

    if (expectedRequestId === "") {
        return undefined;
    }

    const jar = await cookies();
    const payload = parseIntentPayload(jar.get(GOOGLE_AUTH_INTENT_COOKIE)?.value);

    if (!payload || payload.requestId !== expectedRequestId) {
        return undefined;
    }

    return payload;
}

export async function clearGoogleAuthIntent(
    requestId?: string | null,
): Promise<void> {
    const jar = await cookies();
    const expectedRequestId = requestId?.trim() ?? "";

    if (expectedRequestId !== "") {
        const payload = parseIntentPayload(jar.get(GOOGLE_AUTH_INTENT_COOKIE)?.value);

        // 다른 탭이 덮어쓴 요청은 지우지 않는다.
        if (!payload || payload.requestId !== expectedRequestId) {
            return;
        }
    }

    jar.delete(GOOGLE_AUTH_INTENT_COOKIE);
}
