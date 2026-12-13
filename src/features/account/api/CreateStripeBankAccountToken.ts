"use client";

import { loadStripe } from "@stripe/stripe-js";
import type { BankAccountDraft } from "@/features/account/model/BankAccount";

export type StripeBankAccountTokenResult =
    | { ok: true; bankAccountToken: string }
    | { ok: false; message: string };

function readStripePublishableKey(): string | undefined {
    const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim();

    return key && key !== "" ? key : undefined;
}

// 원본 계좌번호는 Stripe.js만 보고, 서버에는 btok_만 보낸다.
export async function createStripeBankAccountToken(
    draft: BankAccountDraft,
): Promise<StripeBankAccountTokenResult> {
    const publishableKey = readStripePublishableKey();

    if (!publishableKey) {
        return {
            ok: false,
            message: "Stripe 공개 키가 없어요. NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY를 확인해 주세요.",
        };
    }

    try {
        const stripe = await loadStripe(publishableKey);

        if (!stripe) {
            return { ok: false, message: "Stripe를 불러오지 못했어요." };
        }

        const result = await stripe.createToken("bank_account", {
            country: "US",
            currency: "usd",
            routing_number: draft.routingNumber.replace(/\D/g, ""),
            account_number: draft.accountNumber.replace(/\s/g, ""),
            account_holder_name: draft.accountHolderName.trim(),
            account_holder_type: draft.accountHolderType,
        });

        if (result.error) {
            return {
                ok: false,
                message: result.error.message || "은행 계좌 토큰을 만들지 못했어요.",
            };
        }

        const token = result.token?.id?.trim() ?? "";

        if (!token.startsWith("btok_")) {
            return { ok: false, message: "은행 계좌 토큰 형식이 올바르지 않아요." };
        }

        return { ok: true, bankAccountToken: token };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error ? error.message : "은행 계좌 토큰을 만들지 못했어요.",
        };
    }
}
