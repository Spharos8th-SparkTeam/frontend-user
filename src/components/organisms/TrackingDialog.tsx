"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/atoms/Button";

type TrackingDialogProps = {
    trackingNumber: string;
    productTitle: string;
    onClose: () => void;
};

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(", ");

// 택배사 API 연동 전 배송 조회 모달. 운송장 등록 UI는 두지 않는다.
export function TrackingDialog({ trackingNumber, productTitle, onClose }: TrackingDialogProps) {
    const titleId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        const dialog = dialogRef.current;
        const previous =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;

        dialog?.querySelector<HTMLButtonElement>("button")?.focus();

        function onKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                event.preventDefault();
                onCloseRef.current();
                return;
            }

            if (event.key !== "Tab" || !dialog) {
                return;
            }

            const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));

            if (focusable.length === 0) {
                return;
            }

            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement;

            if (event.shiftKey && active === first) {
                event.preventDefault();
                last.focus();
                return;
            }

            if (!event.shiftKey && active === last) {
                event.preventDefault();
                first.focus();
            }
        }

        document.addEventListener("keydown", onKeyDown);

        return () => {
            document.removeEventListener("keydown", onKeyDown);

            if (previous?.isConnected) {
                previous.focus();
            }
        };
    }, []);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 px-4">
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="w-full max-w-md rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(90,60,30,0.04)] sm:p-6"
            >
                <h2 id={titleId} className="text-base font-semibold text-[#1C1917]">
                    배송 조회
                </h2>
                <p className="mt-2 text-sm text-[#6F675F]">{productTitle}</p>
                <dl className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#E7DFD6] bg-[#FFF9F4] p-4">
                    <div>
                        <dt className="text-xs text-[#8A8178]">운송장 번호</dt>
                        <dd className="mt-1 text-sm font-medium text-[#1C1917]">{trackingNumber}</dd>
                    </div>
                    <div>
                        <dt className="text-xs text-[#8A8178]">배송 상태</dt>
                        <dd className="mt-1 text-sm text-[#1C1917]">
                            택배사 API 연동 후 자동으로 조회됩니다.
                        </dd>
                    </div>
                </dl>
                <div className="mt-6">
                    <Button variant="secondary" className="w-full" onClick={onClose}>
                        닫기
                    </Button>
                </div>
            </div>
        </div>
    );
}
