"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Select } from "@/components/atoms/Select";
import { Textarea } from "@/components/atoms/Textarea";
import { FormField } from "@/components/molecules/FormField";
import { getCancelReasons } from "@/features/order/api/TradeActionApi";
import type { CancelReason } from "@/features/order/api/TradeApi";

type OrderCancelDialogProps = {
    productTitle: string;
    submitting?: boolean;
    errorMessage?: string;
    onCancel: () => void;
    onConfirm: (input: { cancelReasonCode: string; cancelDetail?: string }) => void;
    onExpired: (message: string) => void;
};

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function OrderCancelDialog({
    productTitle,
    submitting = false,
    errorMessage = "",
    onCancel,
    onConfirm,
    onExpired,
}: OrderCancelDialogProps) {
    const titleId = useId();
    const reasonId = useId();
    const detailId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    const onCancelRef = useRef(onCancel);
    const [reasons, setReasons] = useState<CancelReason[]>([]);
    const [reasonCode, setReasonCode] = useState("");
    const [cancelDetail, setCancelDetail] = useState("");
    const [loadError, setLoadError] = useState("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        onCancelRef.current = onCancel;
    }, [onCancel]);

    useEffect(() => {
        let cancelled = false;

        async function loadReasons() {
            setLoading(true);
            setLoadError("");

            const result = await getCancelReasons();

            if (cancelled) {
                return;
            }

            if (!result.ok) {
                if (result.expired) {
                    onExpired(result.message);
                    return;
                }

                setReasons([]);
                setLoadError(result.message);
                setLoading(false);
                return;
            }

            setReasons(result.reasons);
            setReasonCode(result.reasons[0]?.reasonCode ?? "");
            setLoading(false);
        }

        void loadReasons();

        return () => {
            cancelled = true;
        };
    }, [onExpired]);

    useEffect(() => {
        const dialog = dialogRef.current;
        const previous =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const releaseInert = dialog ? holdBackgroundInert(dialog) : undefined;

        dialog?.querySelector<HTMLElement>("select, button")?.focus();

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
        if (submitting || loading || reasonCode.trim() === "") {
            return;
        }

        onConfirm({
            cancelReasonCode: reasonCode,
            cancelDetail: cancelDetail.trim() === "" ? undefined : cancelDetail.trim(),
        });
    }

    const reasonOptions = [
        { value: "", label: reasons.length === 0 ? "선택 가능한 사유가 없어요" : "취소 사유 선택" },
        ...reasons.map((reason) => ({
            value: reason.reasonCode,
            label: reason.label,
        })),
    ];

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
                    거래 취소
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#6B678A]">
                    {productTitle} 거래를 취소할까요? 결제 완료 이전은 바로 취소되고, 결제 이후는
                    관리자 확인 후 처리됩니다.
                </p>
                {loading ? (
                    <p className="mt-4 text-sm text-[#6B678A]">취소 사유를 불러오는 중이에요.</p>
                ) : null}
                {loadError ? <p className="mt-4 text-sm text-[#8454E8]">{loadError}</p> : null}
                {errorMessage ? (
                    <p className="mt-4 text-sm text-[#8454E8]">{errorMessage}</p>
                ) : null}
                {!loading && !loadError ? (
                    <div className="mt-4 space-y-4">
                        <FormField id={reasonId} label="취소 사유" required>
                            <Select
                                id={reasonId}
                                value={reasonCode}
                                options={reasonOptions}
                                onChange={setReasonCode}
                                ariaLabel="취소 사유"
                                required
                                variant="field"
                            />
                        </FormField>
                        <FormField id={detailId} label="상세 사유" hint="선택 입력, 최대 500자">
                            <Textarea
                                id={detailId}
                                value={cancelDetail}
                                onChange={setCancelDetail}
                                placeholder="추가로 남길 내용이 있으면 적어 주세요."
                                rows={4}
                                maxLength={500}
                            />
                        </FormField>
                    </div>
                ) : null}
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
                        disabled={submitting || loading || reasonCode.trim() === ""}
                    >
                        {submitting ? "취소 처리 중" : "거래 취소"}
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
