"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Textarea } from "@/components/atoms/Textarea";
import { FormField } from "@/components/molecules/FormField";
import { REFUND_REASON_MAX_LENGTH } from "@/features/payment/model/PaymentRefund";

type OrderRefundDialogProps = {
    productTitle: string;
    initialReason?: string;
    reasonLocked?: boolean;
    submitting?: boolean;
    submitDisabled?: boolean;
    errorMessage?: string;
    onCancel: () => void;
    onConfirm: (reason: string) => void;
};

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function OrderRefundDialog({
    productTitle,
    initialReason = "",
    reasonLocked = false,
    submitting = false,
    submitDisabled = false,
    errorMessage = "",
    onCancel,
    onConfirm,
}: OrderRefundDialogProps) {
    const titleId = useId();
    const reasonId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    const onCancelRef = useRef(onCancel);
    const [reason, setReason] = useState(initialReason);

    useEffect(() => {
        onCancelRef.current = onCancel;
    }, [onCancel]);

    useEffect(() => {
        const dialog = dialogRef.current;
        const previous =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const releaseInert = dialog ? holdBackgroundInert(dialog) : undefined;

        dialog?.querySelector<HTMLElement>("textarea, button")?.focus();

        function onKeyDown(event: KeyboardEvent) {
            if (!dialog) {
                return;
            }

            if (event.key === "Escape") {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (!submitting) {
                    onCancelRef.current();
                }
                return;
            }

            if (event.key !== "Tab") {
                return;
            }

            const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));

            if (focusable.length === 0) {
                return;
            }

            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement;
            const outside = !(active instanceof Node) || !dialog.contains(active);

            if (event.shiftKey && (active === first || outside)) {
                event.preventDefault();
                last.focus();
                return;
            }

            if (!event.shiftKey && (active === last || outside)) {
                event.preventDefault();
                first.focus();
            }
        }

        document.addEventListener("keydown", onKeyDown, true);

        return () => {
            document.removeEventListener("keydown", onKeyDown, true);
            releaseInert?.();

            if (previous?.isConnected) {
                previous.focus();
            }
        };
    }, [submitting]);

    function close() {
        if (submitting) {
            return;
        }

        onCancel();
    }

    function confirm() {
        const trimmed = reason.trim();

        if (submitting || submitDisabled || trimmed === "") {
            return;
        }

        onConfirm(trimmed);
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#29264B]/40 px-4">
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="clay-panel w-full max-w-md rounded-clay p-5 sm:p-6"
            >
                <h2 id={titleId} className="text-base font-semibold text-clay-navy">
                    결제 환불
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#6B678A]">
                    {productTitle} 결제를 전액 환불할까요? 환불이 완료되면 구매 확정과 운송장 등록은
                    할 수 없어요.
                </p>
                {errorMessage ? (
                    <p className="mt-4 text-sm text-[#8454E8]">{errorMessage}</p>
                ) : null}
                <div className="mt-4">
                    <FormField id={reasonId} label="환불 사유" required hint="최대 500자">
                        <Textarea
                            id={reasonId}
                            value={reason}
                            onChange={setReason}
                            placeholder="환불 사유를 적어 주세요."
                            rows={4}
                            maxLength={REFUND_REASON_MAX_LENGTH}
                            required
                            disabled={reasonLocked || submitting}
                        />
                        {reasonLocked ? (
                            <p className="mt-2 text-xs leading-5 text-[#6B678A]">
                                이전 환불 요청과 같은 사유로 다시 시도해요.
                            </p>
                        ) : null}
                    </FormField>
                </div>
                <div className="mt-6 flex gap-2">
                    <Button
                        variant="secondary"
                        className="flex-1"
                        onClick={close}
                        disabled={submitting}
                    >
                        닫기
                    </Button>
                    <Button
                        variant="accent"
                        className="flex-1"
                        onClick={confirm}
                        disabled={submitting || submitDisabled || reason.trim() === ""}
                    >
                        {submitting ? "환불 요청 중" : "환불 요청"}
                    </Button>
                </div>
            </div>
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
