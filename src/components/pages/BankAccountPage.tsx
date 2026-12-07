"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import { BankAccountCard } from "@/components/organisms/BankAccountCard";
import { BankAccountFormDialog } from "@/components/organisms/BankAccountFormDialog";
import { BankAccountTemplate } from "@/components/templates/BankAccountTemplate";
import {
    createBankAccount,
    deleteBankAccount,
    getBankAccountStorageKey,
    listBankAccounts,
    updateBankAccount,
} from "@/features/account/api/BankAccountStore";
import {
    BANK_ACCOUNT_LIMIT,
    createEmptyBankAccountDraft,
    toBankAccountDraft,
    type BankAccount,
    type BankAccountDraft,
} from "@/features/account/model/BankAccount";
import { useMemberSession } from "@/features/auth/model/MemberSession";

type FormState =
    | { mode: "create" }
    | { mode: "edit"; account: BankAccount }
    | null;

type Notice = {
    text: string;
    tone: "success" | "error";
};

const ACCOUNTS_LOGIN_NEXT = "/mypage/accounts";

function readMemberScope(member: { memberId?: string; email: string } | null): string {
    if (!member) {
        return "guest";
    }

    if (member.memberId && member.memberId.trim() !== "") {
        return member.memberId.trim();
    }

    return member.email.trim() || "guest";
}

export function BankAccountPage() {
    const router = useRouter();
    const { member } = useMemberSession();
    const memberScope = readMemberScope(member);
    const [accounts, setAccounts] = useState<BankAccount[]>([]);
    const [ready, setReady] = useState(false);
    const [loginOpen, setLoginOpen] = useState(false);
    const [formState, setFormState] = useState<FormState>(null);
    const [formError, setFormError] = useState("");
    const [deleteTarget, setDeleteTarget] = useState<BankAccount | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [notice, setNotice] = useState<Notice | null>(null);

    useEffect(() => {
        // 회원 전환 시 다른 회원 입력값이 남지 않도록 폼·삭제 확인을 닫는다.
        setFormState(null);
        setFormError("");
        setDeleteTarget(null);
        setSubmitting(false);
        setNotice(null);

        if (!member) {
            setAccounts([]);
            setReady(true);
            setLoginOpen(true);
            return;
        }

        setLoginOpen(false);
        setAccounts(listBankAccounts(memberScope));
        setReady(true);
    }, [member, memberScope]);

    useEffect(() => {
        if (!member) {
            return;
        }

        const accountKey = getBankAccountStorageKey(memberScope);

        // 다른 탭에서 계좌가 바뀌면 목록·추가 버튼 한도를 다시 맞춘다.
        function onStorage(event: StorageEvent) {
            if (event.key !== accountKey && event.key !== null) {
                return;
            }

            const nextAccounts = listBankAccounts(memberScope);

            setAccounts(nextAccounts);
            setFormState((current) => {
                if (!current || current.mode !== "edit") {
                    return current;
                }

                const stillExists = nextAccounts.some(
                    (account) => account.id === current.account.id,
                );

                return stillExists ? current : null;
            });
            setDeleteTarget((current) => {
                if (!current) {
                    return null;
                }

                const stillExists = nextAccounts.some((account) => account.id === current.id);

                return stillExists ? current : null;
            });
        }

        window.addEventListener("storage", onStorage);

        return () => {
            window.removeEventListener("storage", onStorage);
        };
    }, [member, memberScope]);

    const atLimit = accounts.length >= BANK_ACCOUNT_LIMIT;
    const description = `정산 계좌를 최대 ${BANK_ACCOUNT_LIMIT}개까지 저장합니다. ${accounts.length}/${BANK_ACCOUNT_LIMIT}개`;

    function openCreateForm() {
        if (!member) {
            setLoginOpen(true);
            return;
        }

        if (atLimit) {
            setNotice({
                text: `계좌는 최대 ${BANK_ACCOUNT_LIMIT}개까지 등록할 수 있어요.`,
                tone: "error",
            });
            return;
        }

        setNotice(null);
        setFormError("");
        setFormState({ mode: "create" });
    }

    function handleSubmit(draft: BankAccountDraft) {
        if (!member || !formState) {
            setLoginOpen(true);
            return;
        }

        setSubmitting(true);
        setFormError("");

        const result =
            formState.mode === "create"
                ? createBankAccount(memberScope, draft)
                : updateBankAccount(memberScope, formState.account.id, draft);

        setSubmitting(false);

        if (!result.ok) {
            setFormError(result.message);
            return;
        }

        setAccounts(result.accounts);
        setFormState(null);
        setFormError("");
        setNotice({
            text: formState.mode === "create" ? "계좌를 등록했어요." : "계좌를 수정했어요.",
            tone: "success",
        });
    }

    function handleDeleteConfirm() {
        if (!member || !deleteTarget) {
            setLoginOpen(true);
            return;
        }

        const result = deleteBankAccount(memberScope, deleteTarget.id);

        if (!result.ok) {
            setNotice({ text: result.message, tone: "error" });
            setDeleteTarget(null);
            return;
        }

        setAccounts(result.accounts);
        setDeleteTarget(null);
        setNotice({
            text:
                result.accounts.length === 0
                    ? "등록된 계좌가 없어요. 새 계좌를 추가해 주세요."
                    : "계좌를 삭제했어요.",
            tone: "success",
        });
    }

    if (!ready) {
        return (
            <BankAccountTemplate description="계좌 정보를 불러오는 중이에요." actions={null}>
                <p className="text-sm text-clay-muted">잠시만 기다려 주세요.</p>
            </BankAccountTemplate>
        );
    }

    return (
        <>
            <BankAccountTemplate
                description={description}
                actions={
                    <Button variant="primary" onClick={openCreateForm} disabled={atLimit && Boolean(member)}>
                        계좌 추가
                    </Button>
                }
                notice={
                    notice ? (
                        <p
                            className={`rounded-2xl px-4 py-3 text-sm ${
                                notice.tone === "success"
                                    ? "bg-clay-butter/80 text-clay-navy"
                                    : "bg-clay-peach/50 text-clay-purple"
                            }`}
                        >
                            {notice.text}
                        </p>
                    ) : null
                }
            >
                {!member ? (
                    <p className="text-sm text-clay-purple">로그인이 필요한 서비스입니다.</p>
                ) : (
                    accounts.map((account) => (
                        <BankAccountCard
                            key={account.id}
                            account={account}
                            onEdit={(target) => {
                                setNotice(null);
                                setFormError("");
                                setFormState({ mode: "edit", account: target });
                            }}
                            onDelete={(target) => {
                                setNotice(null);
                                setDeleteTarget(target);
                            }}
                        />
                    ))
                )}
            </BankAccountTemplate>

            {formState ? (
                <BankAccountFormDialog
                    mode={formState.mode}
                    initialDraft={
                        formState.mode === "edit"
                            ? toBankAccountDraft(formState.account)
                            : createEmptyBankAccountDraft(accounts.length === 0)
                    }
                    forceDefault={
                        formState.mode === "create"
                            ? accounts.length === 0
                            : accounts.length === 1
                    }
                    submitting={submitting}
                    error={formError}
                    onClose={() => {
                        setFormState(null);
                        setFormError("");
                    }}
                    onSubmit={handleSubmit}
                />
            ) : null}

            {deleteTarget ? (
                <ConfirmDialog
                    message="이 계좌를 삭제할까요?"
                    cancelLabel="취소"
                    confirmLabel="삭제"
                    onCancel={() => setDeleteTarget(null)}
                    onConfirm={handleDeleteConfirm}
                />
            ) : null}

            {loginOpen ? (
                <LoginRequiredDialog
                    message="로그인이 필요한 서비스입니다."
                    cancelLabel="취소"
                    confirmLabel="확인"
                    onCancel={() => {
                        setLoginOpen(false);
                        router.push("/mypage");
                    }}
                    onConfirm={() => {
                        router.push(`/login?next=${encodeURIComponent(ACCOUNTS_LOGIN_NEXT)}`);
                    }}
                />
            ) : null}
        </>
    );
}
