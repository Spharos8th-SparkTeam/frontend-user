"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";

type ShipmentRegisterDialogProps = {
    productTitle: string;
    submitting?: boolean;
    errorMessage?: string;
    onCancel: () => void;
    onConfirm: (input: { courierName: string; trackingNumber: string }) => void;
};

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function ShipmentRegisterDialog({
    productTitle,
    submitting = false,
    errorMessage = "",
    onCancel,
    onConfirm,
}: ShipmentRegisterDialogProps) {
    const titleId = useId();
    const courierId = useId();
    const trackingId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    const onCancelRef = useRef(onCancel);
    const [courierName, setCourierName] = useState("");
    const [trackingNumber, setTrackingNumber] = useState("");

    useEffect(() => {
        onCancelRef.current = onCancel;
    }, [onCancel]);

    useEffect(() => {
        const dialog = dialogRef.current;
        const previous =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const releaseInert = dialog ? holdBackgroundInert(dialog) : undefined;

        dialog?.querySelector<HTMLElement>("input, button")?.focus();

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
        if (submitting || courierName.trim() === "" || trackingNumber.trim() === "") {
            return;
        }

        onConfirm({
            courierName: courierName.trim(),
            trackingNumber: trackingNumber.trim(),
        });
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
                    운송장 등록
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#6B678A]">
                    {productTitle}의 택배사와 운송장 번호를 입력해 주세요. 등록하면 배송중으로
                    바뀝니다.
                </p>
                {errorMessage ? (
                    <p className="mt-4 text-sm text-[#8454E8]">{errorMessage}</p>
                ) : null}
                <div className="mt-4 space-y-4">
                    <FormField id={courierId} label="택배사" required hint="최대 50자">
                        <Input
                            id={courierId}
                            value={courierName}
                            onChange={setCourierName}
                            placeholder="택배사 이름"
                            variant="field"
                            required
                            disabled={submitting}
                            maxLength={50}
                        />
                    </FormField>
                    <FormField id={trackingId} label="운송장 번호" required hint="최대 64자">
                        <Input
                            id={trackingId}
                            value={trackingNumber}
                            onChange={setTrackingNumber}
                            placeholder="운송장 번호"
                            variant="field"
                            required
                            disabled={submitting}
                            maxLength={64}
                        />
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
                        disabled={
                            submitting || courierName.trim() === "" || trackingNumber.trim() === ""
                        }
                    >
                        {submitting ? "등록 중" : "운송장 등록"}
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
