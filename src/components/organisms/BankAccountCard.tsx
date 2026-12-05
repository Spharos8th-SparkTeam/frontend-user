import { Button } from "@/components/atoms/Button";
import type { BankAccount } from "@/features/account/model/BankAccount";

type BankAccountCardProps = {
    account: BankAccount;
    onEdit: (account: BankAccount) => void;
    onDelete: (account: BankAccount) => void;
};

export function BankAccountCard({ account, onEdit, onDelete }: BankAccountCardProps) {
    return (
        <article className="clay-panel rounded-clay p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-clay-navy">
                    {account.bankName.trim() || "은행명 없음"}
                </h3>
                {account.defaultAccount ? (
                    <span className="rounded-full bg-clay-butter px-2.5 py-0.5 text-[11px] font-semibold text-clay-navy">
                        기본
                    </span>
                ) : null}
            </div>
            <p className="mt-2 text-sm text-clay-muted">
                {account.accountHolderName.trim() || "예금주 없음"}
            </p>
            <p className="mt-1 text-sm tabular-nums leading-6 text-clay-navy">
                {account.accountNumber.trim() || "계좌번호 없음"}
            </p>
            <div className="mt-4 flex gap-2">
                <Button variant="secondary" className="min-w-20" onClick={() => onEdit(account)}>
                    수정
                </Button>
                <Button variant="ghost" className="min-w-20" onClick={() => onDelete(account)}>
                    삭제
                </Button>
            </div>
        </article>
    );
}
