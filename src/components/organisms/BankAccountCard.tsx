import { Button } from "@/components/atoms/Button";
import type { BankAccount } from "@/features/account/model/BankAccount";
import { isVerifiedPayoutAccount } from "@/features/account/model/BankAccount";

type BankAccountCardProps = {
    account: BankAccount;
    onSetDefault?: (account: BankAccount) => void;
    onDelete: (account: BankAccount) => void;
};

function statusLabel(account: BankAccount): string {
    if (account.verificationStatus === "VERIFIED") {
        return "인증됨";
    }

    if (account.verificationStatus === "FAILED") {
        return "실패";
    }

    return "대기";
}

export function BankAccountCard({ account, onSetDefault, onDelete }: BankAccountCardProps) {
    const showSetDefault =
        !account.defaultAccount && isVerifiedPayoutAccount(account) && Boolean(onSetDefault);

    return (
        <article className="clay-panel flex items-center gap-4 rounded-clay p-5 shadow-card sm:gap-6 sm:p-6">
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-clay-navy">
                        {account.bankName.trim() || "은행명 없음"}
                    </h3>
                    {account.defaultAccount ? (
                        <span className="rounded-full bg-clay-butter px-2.5 py-0.5 text-[11px] font-semibold text-clay-navy">
                            기본
                        </span>
                    ) : null}
                    <span className="rounded-full bg-clay-lavender/30 px-2.5 py-0.5 text-[11px] font-semibold text-clay-navy">
                        {statusLabel(account)}
                    </span>
                </div>
                <p className="mt-2 text-sm text-clay-muted">
                    {account.holderName.trim() || "예금주 없음"}
                </p>
                <p className="mt-1 text-sm tabular-nums leading-6 text-clay-navy">
                    {account.last4.trim() ? `•••• ${account.last4.trim()}` : "계좌번호 없음"}
                    {account.bankCode ? ` · ${account.bankCode}` : ""}
                </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                {showSetDefault ? (
                    <Button
                        variant="secondary"
                        className="min-w-20"
                        onClick={() => onSetDefault?.(account)}
                    >
                        기본으로
                    </Button>
                ) : null}
                <Button
                    variant="secondary"
                    className="min-w-20"
                    onClick={() => onDelete(account)}
                >
                    삭제
                </Button>
            </div>
        </article>
    );
}
