"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { getOrderShipment } from "@/features/order/api/TradeActionApi";
import type { ShipmentDetail } from "@/features/order/api/TradeApi";

type TrackingDialogProps = {
    tradeId: string;
    productTitle: string;
    onClose: () => void;
    onExpired: (message: string) => void;
    onLoaded?: (shipment: ShipmentDetail | null) => void;
};

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function TrackingDialog({
    tradeId,
    productTitle,
    onClose,
    onExpired,
    onLoaded,
}: TrackingDialogProps) {
    const titleId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    const onLoadedRef = useRef(onLoaded);
    const [loading, setLoading] = useState(true);
    const [missing, setMissing] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [shipment, setShipment] = useState<ShipmentDetail | null>(null);

    useEffect(() => {
        onCloseRef.current = onClose;
        onLoadedRef.current = onLoaded;
    }, [onClose, onLoaded]);

    useEffect(() => {
        let cancelled = false;

        async function loadShipment() {
            setLoading(true);
            setMissing(false);
            setLoadError("");
            setShipment(null);

            const result = await getOrderShipment(tradeId);

            if (cancelled) {
                return;
            }

            if (!result.ok) {
                if (result.expired) {
                    onExpired(result.message);
                    return;
                }

                setLoadError(result.message);
                setLoading(false);
                return;
            }

            setMissing(result.shipment === null);
            setShipment(result.shipment);
            onLoadedRef.current?.(result.shipment);
            setLoading(false);
        }

        void loadShipment();

        return () => {
            cancelled = true;
        };
    }, [onExpired, tradeId]);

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
                event.preventDefault();
                event.stopImmediatePropagation();
                onCloseRef.current();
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
    }, []);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#29264B]/40 px-4">
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="clay-panel max-h-[min(80vh,36rem)] w-full max-w-md overflow-y-auto rounded-clay p-5 sm:p-6"
            >
                <h2 id={titleId} className="text-base font-semibold text-[#29264B]">
                    배송 조회
                </h2>
                <p className="mt-2 text-sm text-[#6B678A]">{productTitle}</p>
                {loading ? (
                    <p className="mt-4 text-sm text-[#6B678A]">배송 정보를 불러오는 중이에요.</p>
                ) : null}
                {loadError ? <p className="mt-4 text-sm text-[#8454E8]">{loadError}</p> : null}
                {missing ? (
                    <p className="mt-4 text-sm text-[#6B678A]">아직 등록된 배송 정보가 없어요.</p>
                ) : null}
                {shipment ? (
                    <>
                        <dl className="mt-5 flex flex-col gap-3 rounded-2xl border border-clay-line bg-white/70 p-4">
                            <div>
                                <dt className="text-xs text-[#6B678A]">택배사</dt>
                                <dd className="mt-1 text-sm font-medium text-[#29264B]">
                                    {shipment.courierName}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs text-[#6B678A]">운송장 번호</dt>
                                <dd className="mt-1 text-sm font-medium text-[#29264B]">
                                    {shipment.trackingNumber}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-xs text-[#6B678A]">배송 상태</dt>
                                <dd className="mt-1 text-sm text-[#29264B]">
                                    {shipment.statusLabel}
                                </dd>
                            </div>
                            {shipment.shippedAt ? (
                                <div>
                                    <dt className="text-xs text-[#6B678A]">발송 일시</dt>
                                    <dd className="mt-1 text-sm text-[#29264B]">
                                        {shipment.shippedAt}
                                    </dd>
                                </div>
                            ) : null}
                            {shipment.deliveredAt ? (
                                <div>
                                    <dt className="text-xs text-[#6B678A]">배송 완료 일시</dt>
                                    <dd className="mt-1 text-sm text-[#29264B]">
                                        {shipment.deliveredAt}
                                    </dd>
                                </div>
                            ) : null}
                        </dl>
                        {shipment.checkpoints.length > 0 ? (
                            <ol className="mt-4 flex flex-col gap-3">
                                {shipment.checkpoints.map((checkpoint, index) => (
                                    <li
                                        key={`${checkpoint.statusCode}-${checkpoint.occurredAt ?? index}`}
                                        className="rounded-2xl border border-clay-line bg-white/70 p-4"
                                    >
                                        <p className="text-sm font-medium text-[#29264B]">
                                            {checkpoint.description}
                                        </p>
                                        <p className="mt-1 text-xs text-[#6B678A]">
                                            {[checkpoint.statusCode, checkpoint.occurredAt]
                                                .filter(Boolean)
                                                .join(" · ")}
                                        </p>
                                    </li>
                                ))}
                            </ol>
                        ) : (
                            <p className="mt-4 text-sm text-[#6B678A]">
                                아직 택배 이동 기록이 없어요.
                            </p>
                        )}
                    </>
                ) : null}
                <div className="mt-6">
                    <Button variant="secondary" className="w-full" onClick={onClose}>
                        닫기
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
