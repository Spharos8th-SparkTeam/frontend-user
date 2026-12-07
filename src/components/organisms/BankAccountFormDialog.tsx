"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Checkbox } from "@/components/atoms/Checkbox";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";
import {
    createEmptyBankAccountDraft,
    type BankAccountDraft,
} from "@/features/account/model/BankAccount";

type BankAccountFormDialogProps = {
    mode: "create" | "edit";
    initialDraft?: BankAccountDraft;
    forceDefault?: boolean;
    submitting?: boolean;
    error?: string;
    onClose: () => void;
    onSubmit: (draft: BankAccountDraft) => void;
};

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function BankAccountFormDialog({
    mode,
    initialDraft,
    forceDefault = false,
    submitting = false,
    error = "",
    onClose,
    onSubmit,
}: BankAccountFormDialogProps) {
    const titleId = useId();
    const dialogRef = useRef<HTMLFormElement>(null);
    const onCloseRef = useRef(onClose);
    const [draft, setDraft] = useState<BankAccountDraft>(
        initialDraft ?? createEmptyBankAccountDraft(forceDefault),
    );

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        const dialog = dialogRef.current;
        const previous =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const releaseInert = dialog ? holdBackgroundInert(dialog) : undefined;

        dialog?.querySelector<HTMLInputElement>("input")?.focus();

        function onKeyDown(event: KeyboardEvent) {
            if (!dialog) {
                return;
            }

            if (event.key === "Escape") {
                event.preventDefault();
                onCloseRef.current();
                return;
            }

            if (event.key !== "Tab") {
                return;
            }

            const focusable = [
                ...dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
            ].filter((element) => !element.hasAttribute("disabled"));

            if (focusable.length === 0) {
                return;
            }

            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement;

            if (event.shiftKey && active === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && active === last) {
                event.preventDefault();
                first.focus();
            }
        }

        document.addEventListener("keydown", onKeyDown);

        return () => {
            document.removeEventListener("keydown", onKeyDown);
            releaseInert?.();
            previous?.focus();
        };
    }, []);

    function updateDraft<K extends keyof BankAccountDraft>(key: K, value: BankAccountDraft[K]) {
        setDraft((current) => ({ ...current, [key]: value }));
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#29264B]/40 px-4 py-6">
            <form
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="max-h-[min(90vh,720px)] w-full max-w-md overflow-y-auto clay-panel rounded-clay p-5 sm:p-6"
                onSubmit={(event) => {
                    event.preventDefault();
                    // API·형식 검증 없이 입력값을 그대로 저장한다.
                    onSubmit({
                        accountHolderName: draft.accountHolderName,
                        bankName: draft.bankName,
                        accountNumber: draft.accountNumber,
                        defaultAccount: forceDefault ? true : draft.defaultAccount,
                    });
                }}
            >
                <div className="flex items-start justify-between gap-3">
                    <h2 id={titleId} className="text-lg font-semibold text-clay-navy">
                        {mode === "create" ? "계좌 추가" : "계좌 수정"}
                    </h2>
                    <Button variant="ghost" ariaLabel="닫기" onClick={onClose}>
                        닫기
                    </Button>
                </div>
                <p className="mt-2 text-sm leading-6 text-clay-muted">
                    정산 받을 계좌를 등록해요. 기본 계좌는 1개만 둘 수 있어요.
                </p>
                <div className="mt-5 flex flex-col gap-4">
                    <FormField id="bank-account-holder" label="예금주">
                        <Input
                            id="bank-account-holder"
                            variant="field"
                            value={draft.accountHolderName}
                            placeholder="예금주명"
                            onChange={(value) => updateDraft("accountHolderName", value)}
                        />
                    </FormField>
                    <FormField id="bank-account-bank-name" label="은행">
                        <Input
                            id="bank-account-bank-name"
                            variant="field"
                            value={draft.bankName}
                            placeholder="은행명"
                            onChange={(value) => updateDraft("bankName", value)}
                        />
                    </FormField>
                    <FormField id="bank-account-number" label="계좌번호">
                        <Input
                            id="bank-account-number"
                            variant="field"
                            value={draft.accountNumber}
                            placeholder="계좌번호"
                            onChange={(value) => updateDraft("accountNumber", value)}
                        />
                    </FormField>
                    <Checkbox
                        id="bank-account-default"
                        checked={forceDefault ? true : draft.defaultAccount}
                        onChange={(checked) => {
                            if (forceDefault) {
                                return;
                            }

                            updateDraft("defaultAccount", checked);
                        }}
                    >
                        기본 계좌로 설정
                    </Checkbox>
                    {error ? (
                        <p className="text-sm leading-6 text-clay-purple" role="alert">
                            {error}
                        </p>
                    ) : null}
                </div>
                <div className="mt-6 flex gap-2">
                    <Button
                        variant="secondary"
                        className="flex-1"
                        disabled={submitting}
                        onClick={onClose}
                    >
                        취소
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        className="flex-1"
                        disabled={submitting}
                    >
                        {submitting ? "저장 중" : mode === "create" ? "등록" : "저장"}
                    </Button>
                </div>
            </form>
        </div>
    );
}

function holdBackgroundInert(dialog: HTMLElement): () => void {
    const locked: HTMLElement[] = [];

    for (const element of document.body.children) {
        if (!(element instanceof HTMLElement) || element.contains(dialog)) {
            continue;
        }

        if (element.hasAttribute("inert")) {
            continue;
        }

        element.setAttribute("inert", "");
        locked.push(element);
    }

    return () => {
        locked.forEach((element) => element.removeAttribute("inert"));
    };
}
