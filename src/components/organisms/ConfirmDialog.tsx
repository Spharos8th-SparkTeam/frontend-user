import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/atoms/Button";

type ConfirmDialogProps = {
    message: string;
    cancelLabel?: string;
    confirmLabel: string;
    submitting?: boolean;
    onCancel: () => void;
    onConfirm: () => void;
};

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(", ");

/* 삭제 확인처럼 취소와 확인 두 선택지만 묻는 팝업 */
export function ConfirmDialog({
    message,
    cancelLabel,
    confirmLabel,
    submitting = false,
    onCancel,
    onConfirm,
}: ConfirmDialogProps) {
    const messageId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    const onCancelRef = useRef(onCancel);
    const restoreFocusRef = useRef(true);

    useEffect(() => {
        onCancelRef.current = onCancel;
    }, [onCancel]);

    useEffect(() => {
        const dialog = dialogRef.current;
        const previous =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const releaseInert = dialog ? holdBackgroundInert(dialog) : undefined;

        dialog?.querySelector<HTMLButtonElement>("button")?.focus();

        function onKeyDown(event: KeyboardEvent) {
            if (!dialog) {
                return;
            }

            if (event.key === "Escape") {
                // 아래에 열린 폼보다 먼저 Escape를 소비한다.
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

            if (restoreFocusRef.current && previous?.isConnected) {
                previous.focus();
            }
        };
    }, [submitting]);

    function cancel() {
        if (submitting) {
            return;
        }

        restoreFocusRef.current = true;
        onCancel();
    }

    function confirm() {
        if (submitting) {
            return;
        }

        restoreFocusRef.current = false;
        onConfirm();
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#29264B]/40 px-4">
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={messageId}
                className="clay-panel w-full max-w-sm rounded-clay p-5 sm:p-6"
            >
                <p id={messageId} className="text-sm text-clay-navy">
                    {message}
                </p>
                <div className="mt-6 flex gap-2">
                    {cancelLabel ? (
                        <Button
                            variant="secondary"
                            className="flex-1"
                            onClick={cancel}
                            disabled={submitting}
                        >
                            {cancelLabel}
                        </Button>
                    ) : null}
                    <Button
                        variant="accent"
                        className="flex-1"
                        onClick={confirm}
                        disabled={submitting}
                    >
                        {submitting ? "처리 중" : confirmLabel}
                    </Button>
                </div>
            </div>
        </div>
    );
}

// 확인창 뒤의 수정 링크처럼 배경이 포커스를 받지 않게 한다.
function holdBackgroundInert(dialog: HTMLElement): () => void {
    const locked: HTMLElement[] = [];

    function visit(node: Element) {
        if (node === dialog) {
            return;
        }

        if (node.contains(dialog)) {
            Array.from(node.children).forEach(visit);
            return;
        }

        if (!(node instanceof HTMLElement) || node.hasAttribute("inert")) {
            return;
        }

        node.setAttribute("inert", "");
        locked.push(node);
    }

    Array.from(document.body.children).forEach(visit);

    return () => {
        locked.forEach((node) => node.removeAttribute("inert"));
    };
}
