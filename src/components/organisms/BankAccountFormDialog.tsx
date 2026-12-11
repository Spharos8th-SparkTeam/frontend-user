"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";
import {
    createEmptyBankAccountDraft,
    validateBankAccountDraft,
    type BankAccountDraft,
} from "@/features/account/model/BankAccount";

type BankAccountFormDialogProps = {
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
    submitting = false,
    error = "",
    onClose,
    onSubmit,
}: BankAccountFormDialogProps) {
    const titleId = useId();
    const dialogRef = useRef<HTMLFormElement>(null);
    const onCloseRef = useRef(onClose);
    const [draft, setDraft] = useState<BankAccountDraft>(createEmptyBankAccountDraft());
    const [localError, setLocalError] = useState("");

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
        setLocalError("");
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
                    const message = validateBankAccountDraft(draft);

                    if (message) {
                        setLocalError(message);
                        return;
                    }

                    onSubmit({
                        accountHolderName: draft.accountHolderName.trim(),
                        routingNumber: draft.routingNumber.replace(/\D/g, ""),
                        accountNumber: draft.accountNumber.replace(/\s/g, ""),
                        accountHolderType: draft.accountHolderType,
                    });
                }}
            >
                <div className="flex items-start justify-between gap-3">
                    <h2 id={titleId} className="text-lg font-semibold text-clay-navy">
                        은행 계좌 추가
                    </h2>
                    <Button variant="ghost" ariaLabel="닫기" onClick={onClose}>
                        닫기
                    </Button>
                </div>
                <p className="mt-2 text-sm leading-6 text-clay-muted">
                    계좌번호는 Stripe로만 전달되고 우리 서버에는 저장되지 않아요. 등록하면 기존
                    계좌는 그대로 두고 새 계좌가 목록에 추가돼요.
                </p>
                <div className="mt-5 flex flex-col gap-4">
                    <FormField id="bank-account-holder" label="예금주" required>
                        <Input
                            id="bank-account-holder"
                            variant="field"
                            value={draft.accountHolderName}
                            placeholder="예금주명"
                            onChange={(value) => updateDraft("accountHolderName", value)}
                        />
                    </FormField>
                    <FormField id="bank-account-routing" label="라우팅 번호" required>
                        <Input
                            id="bank-account-routing"
                            variant="field"
                            value={draft.routingNumber}
                            placeholder="9자리"
                            onChange={(value) =>
                                updateDraft("routingNumber", value.replace(/\D/g, "").slice(0, 9))
                            }
                        />
                    </FormField>
                    <FormField id="bank-account-number" label="계좌번호" required>
                        <Input
                            id="bank-account-number"
                            variant="field"
                            value={draft.accountNumber}
                            placeholder="계좌번호"
                            onChange={(value) => updateDraft("accountNumber", value)}
                        />
                    </FormField>
                    {localError || error ? (
                        <p className="text-sm leading-6 text-clay-purple" role="alert">
                            {localError || error}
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
                        {submitting ? "등록 중" : "등록"}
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
