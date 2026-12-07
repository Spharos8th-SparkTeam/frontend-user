export const BANK_ACCOUNT_LIMIT = 5;

export type BankAccount = {
    id: string;
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    defaultAccount: boolean;
};

export type BankAccountDraft = {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    defaultAccount: boolean;
};

export function createEmptyBankAccountDraft(defaultAccount = false): BankAccountDraft {
    return {
        accountHolderName: "",
        bankName: "",
        accountNumber: "",
        defaultAccount,
    };
}

export function toBankAccountDraft(account: BankAccount): BankAccountDraft {
    return {
        accountHolderName: account.accountHolderName,
        bankName: account.bankName,
        accountNumber: account.accountNumber,
        defaultAccount: account.defaultAccount,
    };
}

export function createBankAccountId(): string {
    return `account-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
