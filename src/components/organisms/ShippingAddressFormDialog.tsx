"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Checkbox } from "@/components/atoms/Checkbox";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";
import {
    createEmptyShippingAddressDraft,
    formatPhoneNumber,
    validateShippingAddressDraft,
    type ShippingAddressDraft,
} from "@/features/address/model/ShippingAddress";

type ShippingAddressFormDialogProps = {
    mode: "create" | "edit";
    initialDraft?: ShippingAddressDraft;
    /** 안내창 확인 후 한 번만 기본 배송지 체크를 다시 켠다. */
    shouldRestoreDefaultAddress?: boolean;
    onDefaultAddressRestored?: () => void;
    /** 상위 안내창이 열려 있으면 Escape로 폼을 닫지 않는다. */
    blockEscape?: boolean;
    submitting?: boolean;
    onClose: () => void;
    onSubmit: (draft: ShippingAddressDraft) => void;
};

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function ShippingAddressFormDialog({
    mode,
    initialDraft,
    shouldRestoreDefaultAddress = false,
    onDefaultAddressRestored,
    blockEscape = false,
    submitting = false,
    onClose,
    onSubmit,
}: ShippingAddressFormDialogProps) {
    const titleId = useId();
    const dialogRef = useRef<HTMLFormElement>(null);
    const onCloseRef = useRef(onClose);
    const blockEscapeRef = useRef(blockEscape);
    const onDefaultAddressRestoredRef = useRef(onDefaultAddressRestored);
    const [draft, setDraft] = useState<ShippingAddressDraft>(
        initialDraft ?? createEmptyShippingAddressDraft(),
    );
    const [error, setError] = useState("");

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        blockEscapeRef.current = blockEscape;
    }, [blockEscape]);

    useEffect(() => {
        onDefaultAddressRestoredRef.current = onDefaultAddressRestored;
    }, [onDefaultAddressRestored]);

    useEffect(() => {
        if (!shouldRestoreDefaultAddress) {
            return;
        }

        setDraft((current) =>
            current.defaultAddress ? current : { ...current, defaultAddress: true },
        );
        onDefaultAddressRestoredRef.current?.();
    }, [shouldRestoreDefaultAddress]);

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
                if (blockEscapeRef.current) {
                    return;
                }

                event.preventDefault();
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

        document.addEventListener("keydown", onKeyDown);

        return () => {
            document.removeEventListener("keydown", onKeyDown);
            releaseInert?.();

            if (previous?.isConnected) {
                previous.focus();
            }
        };
    }, []);

    function updateDraft<Key extends keyof ShippingAddressDraft>(
        key: Key,
        value: ShippingAddressDraft[Key],
    ) {
        setDraft((current) => ({ ...current, [key]: value }));
        setError("");
    }

    function submit() {
        if (submitting) {
            return;
        }

        const message = validateShippingAddressDraft(draft);

        if (message) {
            setError(message);
            return;
        }

        onSubmit({
            recipientName: draft.recipientName.trim(),
            phoneNumber: formatPhoneNumber(draft.phoneNumber),
            addressLine: draft.addressLine.trim(),
            addressDetail: draft.addressDetail.trim(),
            postcode: draft.postcode.trim(),
            defaultAddress: draft.defaultAddress,
        });
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 px-4 py-6">
            <form
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="max-h-[min(90vh,720px)] w-full max-w-md overflow-y-auto rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(90,60,30,0.04)] sm:p-6"
                onSubmit={(event) => {
                    event.preventDefault();
                    submit();
                }}
            >
                <div className="flex items-start justify-between gap-3">
                    <h2 id={titleId} className="text-lg font-semibold text-[#1C1917]">
                        {mode === "create" ? "새 배송지" : "배송지 수정"}
                    </h2>
                    <Button variant="ghost" ariaLabel="닫기" onClick={onClose}>
                        닫기
                    </Button>
                </div>
                <p className="mt-2 text-sm leading-6 text-[#6F675F]">
                    기본 배송지는 항상 1개입니다. 기본 배송지는 다른 주소를 기본으로 바꾼 뒤에만
                    삭제할 수 있어요.
                </p>
                <div className="mt-5 flex flex-col gap-4">
                    <FormField id="shipping-recipient-name" label="이름" required>
                        <Input
                            id="shipping-recipient-name"
                            variant="field"
                            value={draft.recipientName}
                            placeholder="수령인 이름"
                            onChange={(value) => updateDraft("recipientName", value)}
                        />
                    </FormField>
                    <FormField id="shipping-phone-number" label="전화번호" required>
                        <Input
                            id="shipping-phone-number"
                            variant="field"
                            value={draft.phoneNumber}
                            placeholder="숫자만 입력"
                            onChange={(value) => updateDraft("phoneNumber", formatPhoneNumber(value))}
                        />
                    </FormField>
                    <FormField id="shipping-postcode" label="우편번호" required>
                        <Input
                            id="shipping-postcode"
                            variant="field"
                            value={draft.postcode}
                            placeholder="우편번호"
                            onChange={(value) =>
                                updateDraft("postcode", value.replace(/\D/g, "").slice(0, 6))
                            }
                        />
                    </FormField>
                    <FormField id="shipping-address-line" label="주소" required>
                        <Input
                            id="shipping-address-line"
                            variant="field"
                            value={draft.addressLine}
                            placeholder="기본 주소"
                            onChange={(value) => updateDraft("addressLine", value)}
                        />
                    </FormField>
                    <FormField id="shipping-address-detail" label="상세주소" required>
                        <Input
                            id="shipping-address-detail"
                            variant="field"
                            value={draft.addressDetail}
                            placeholder="상세 주소"
                            onChange={(value) => updateDraft("addressDetail", value)}
                        />
                    </FormField>
                    <Checkbox
                        id="shipping-default-address"
                        checked={draft.defaultAddress}
                        onChange={(checked) => updateDraft("defaultAddress", checked)}
                    >
                        기본 배송지로 설정
                    </Checkbox>
                </div>
                {error ? <p className="mt-4 text-sm text-[#BA5847]">{error}</p> : null}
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
