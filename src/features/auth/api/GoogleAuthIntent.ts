"use server";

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

export async function saveGoogleAuthIntent(input: {
    intent: GoogleAuthIntent;
    next?: string;
    agreements?: GoogleAuthAgreement[];
}): Promise<void> {
    const payload: GoogleAuthIntentPayload = {
        intent: input.intent,
        next: readNextPath(input.next ?? null),
        agreements: input.agreements ?? [],
    };
    const jar = await cookies();

    jar.set(GOOGLE_AUTH_INTENT_COOKIE, JSON.stringify(payload), INTENT_COOKIE_OPTIONS);
}

export async function readGoogleAuthIntent(): Promise<GoogleAuthIntentPayload | undefined> {
    const jar = await cookies();
    const raw = jar.get(GOOGLE_AUTH_INTENT_COOKIE)?.value;

    if (!raw) {
        return undefined;
    }

    try {
        const parsed = JSON.parse(raw) as unknown;

        if (!isRecord(parsed) || (parsed.intent !== "login" && parsed.intent !== "signup")) {
            return undefined;
        }

        return {
            intent: parsed.intent,
            next: readNextPath(typeof parsed.next === "string" ? parsed.next : null),
            agreements: toAgreements(parsed.agreements),
        };
    } catch {
        return undefined;
    }
}

export async function clearGoogleAuthIntent(): Promise<void> {
    const jar = await cookies();

    jar.delete(GOOGLE_AUTH_INTENT_COOKIE);
}
