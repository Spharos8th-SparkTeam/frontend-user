import {
    BANK_ACCOUNT_LIMIT,
    createBankAccountId,
    type BankAccount,
    type BankAccountDraft,
} from "@/features/account/model/BankAccount";

const BANK_ACCOUNT_KEY_PREFIX = "respark-bank-accounts";

export function getBankAccountStorageKey(memberScope: string): string {
    return `${BANK_ACCOUNT_KEY_PREFIX}:${memberScope}`;
}

function storageKey(memberScope: string): string {
    return getBankAccountStorageKey(memberScope);
}

function readRawAccounts(memberScope: string): BankAccount[] {
    if (typeof window === "undefined") {
        return [];
    }

    try {
        const raw = window.localStorage.getItem(storageKey(memberScope));

        if (!raw) {
            return [];
        }

        const parsed = JSON.parse(raw) as unknown;

        if (!Array.isArray(parsed)) {
            return [];
        }

        return parsed
            .map((item) => normalizeAccount(item))
            .filter((item): item is BankAccount => item !== null);
    } catch {
        return [];
    }
}

function normalizeAccount(value: unknown): BankAccount | null {
    if (!value || typeof value !== "object") {
        return null;
    }

    const record = value as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id.trim() : "";

    if (!id) {
        return null;
    }

    return {
        id,
        accountHolderName:
            typeof record.accountHolderName === "string" ? record.accountHolderName : "",
        bankName: typeof record.bankName === "string" ? record.bankName : "",
        accountNumber: typeof record.accountNumber === "string" ? record.accountNumber : "",
        defaultAccount: Boolean(record.defaultAccount),
    };
}

type WriteAccountsResult =
    | { ok: true; accounts: BankAccount[] }
    | { ok: false; message: string };

function writeAccounts(memberScope: string, accounts: BankAccount[]): WriteAccountsResult {
    const normalized = ensureSingleDefault(accounts);

    if (typeof window !== "undefined") {
        try {
            window.localStorage.setItem(storageKey(memberScope), JSON.stringify(normalized));
        } catch {
            return {
                ok: false,
                message: "저장 공간이 부족해요. 브라우저 저장 공간을 비운 뒤 다시 시도해 주세요.",
            };
        }
    }

    return { ok: true, accounts: normalized };
}

function ensureSingleDefault(accounts: BankAccount[]): BankAccount[] {
    if (accounts.length === 0) {
        return [];
    }

    const defaultIndex = accounts.findIndex((account) => account.defaultAccount);
    const selectedIndex = defaultIndex >= 0 ? defaultIndex : 0;

    return accounts.map((account, index) => ({
        ...account,
        defaultAccount: index === selectedIndex,
    }));
}

export function listBankAccounts(memberScope: string): BankAccount[] {
    return ensureSingleDefault(readRawAccounts(memberScope));
}

export function createBankAccount(
    memberScope: string,
    draft: BankAccountDraft,
): { ok: true; accounts: BankAccount[] } | { ok: false; message: string } {
    const current = listBankAccounts(memberScope);

    if (current.length >= BANK_ACCOUNT_LIMIT) {
        return { ok: false, message: `계좌는 최대 ${BANK_ACCOUNT_LIMIT}개까지 등록할 수 있어요.` };
    }

    const nextAccount: BankAccount = {
        id: createBankAccountId(),
        accountHolderName: draft.accountHolderName,
        bankName: draft.bankName,
        accountNumber: draft.accountNumber,
        defaultAccount: current.length === 0 ? true : draft.defaultAccount,
    };

    let next = [...current, nextAccount];

    if (nextAccount.defaultAccount) {
        next = next.map((account) => ({
            ...account,
            defaultAccount: account.id === nextAccount.id,
        }));
    }

    return writeAccounts(memberScope, next);
}

export function updateBankAccount(
    memberScope: string,
    accountId: string,
    draft: BankAccountDraft,
): { ok: true; accounts: BankAccount[] } | { ok: false; message: string } {
    const current = listBankAccounts(memberScope);
    const target = current.find((account) => account.id === accountId);

    if (!target) {
        return { ok: false, message: "계좌를 찾을 수 없어요." };
    }

    const onlyAccount = current.length === 1;
    const nextDefault = onlyAccount ? true : draft.defaultAccount;

    let next = current.map((account) =>
        account.id === accountId
            ? {
                  ...account,
                  accountHolderName: draft.accountHolderName,
                  bankName: draft.bankName,
                  accountNumber: draft.accountNumber,
                  defaultAccount: nextDefault,
              }
            : account,
    );

    if (nextDefault) {
        next = next.map((account) => ({
            ...account,
            defaultAccount: account.id === accountId,
        }));
    } else if (target.defaultAccount) {
        // 기본 계좌 해제만은 막고, 다른 계좌를 기본으로 고르게 한다.
        return {
            ok: false,
            message: "다른 계좌를 먼저 기본 계좌로 지정해 주세요.",
        };
    }

    return writeAccounts(memberScope, next);
}

export function deleteBankAccount(
    memberScope: string,
    accountId: string,
): { ok: true; accounts: BankAccount[] } | { ok: false; message: string } {
    const current = listBankAccounts(memberScope);
    const target = current.find((account) => account.id === accountId);

    if (!target) {
        return { ok: false, message: "계좌를 찾을 수 없어요." };
    }

    if (target.defaultAccount && current.length > 1) {
        return {
            ok: false,
            message: "기본 계좌는 다른 계좌를 기본으로 바꾼 뒤에만 삭제할 수 있어요.",
        };
    }

    const next = current.filter((account) => account.id !== accountId);

    return writeAccounts(memberScope, next);
}
