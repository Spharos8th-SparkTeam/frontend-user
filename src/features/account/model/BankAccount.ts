export const BANK_ACCOUNT_LIMIT = 5;

export type PayoutVerificationStatus = "PENDING" | "VERIFIED" | "FAILED";

export type PayoutRegistrationStatus = "UNREGISTERED" | "INCOMPLETE" | "COMPLETE";

export type PayoutOnboardingPurpose = "ONBOARD" | "UPDATE";

export type BankAccount = {
    id: string;
    holderName: string;
    bankName: string;
    bankCode?: string;
    last4: string;
    verificationStatus: PayoutVerificationStatus;
    defaultAccount: boolean;
    stripeAccountId?: string;
    externalAccountId?: string;
};

export type BankAccountDraft = {
    accountHolderName: string;
    routingNumber: string;
    accountNumber: string;
    accountHolderType: "individual" | "company";
};

export function createEmptyBankAccountDraft(): BankAccountDraft {
    return {
        accountHolderName: "",
        routingNumber: "",
        accountNumber: "",
        accountHolderType: "individual",
    };
}

export function isVerifiedPayoutAccount(account: BankAccount): boolean {
    return account.verificationStatus === "VERIFIED";
}

export function formatBankAccountLabel(account: BankAccount): string {
    const bank = account.bankName.trim() || "은행";
    const holder = account.holderName.trim() || "예금주";
    const last4 = account.last4.trim() ? `••••${account.last4.trim()}` : "계좌";
    const status =
        account.verificationStatus === "VERIFIED"
            ? ""
            : ` · ${account.verificationStatus}`;

    return `${bank} · ${holder} · ${last4}${status}${account.defaultAccount ? " · 기본" : ""}`;
}

export function validateBankAccountDraft(draft: BankAccountDraft): string | undefined {
    if (draft.accountHolderName.trim() === "") {
        return "예금주 이름을 입력해 주세요.";
    }

    const routing = draft.routingNumber.replace(/\D/g, "");

    if (routing.length !== 9) {
        return "라우팅 번호 9자리를 입력해 주세요.";
    }

    const accountNumber = draft.accountNumber.replace(/\s/g, "");

    if (accountNumber.length < 4) {
        return "계좌번호를 입력해 주세요.";
    }

    return undefined;
}
