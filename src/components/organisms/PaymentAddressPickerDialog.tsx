"use client";

import { Button } from "@/components/atoms/Button";
import { formatShippingAddressLine, type ShippingAddress } from "@/features/address/model/ShippingAddress";

type PaymentAddressPickerDialogProps = {
    addresses: ShippingAddress[];
    selectedId: string;
    onSelect: (addressId: string) => void;
    onClose: () => void;
    onManage: () => void;
};

export function PaymentAddressPickerDialog({
    addresses,
    selectedId,
    onSelect,
    onClose,
    onManage,
}: PaymentAddressPickerDialogProps) {
    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#29264B]/35 p-4 sm:items-center">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="payment-address-picker-title"
                className="clay-panel w-full max-w-lg rounded-clay p-5 sm:p-6"
            >
                <h2 id="payment-address-picker-title" className="text-lg font-semibold text-clay-navy">
                    배송지 선택
                </h2>
                <p className="mt-2 text-sm leading-6 text-clay-muted">
                    기본 배송지가 자동으로 선택돼요. 다른 주소로 바꿀 수 있어요.
                </p>
                <ul className="mt-5 flex max-h-72 flex-col gap-3 overflow-y-auto">
                    {addresses.map((address) => {
                        const selected = address.id === selectedId;

                        return (
                            <li key={address.id}>
                                <button
                                    type="button"
                                    onClick={() => onSelect(address.id)}
                                    className={`w-full rounded-2xl border px-4 py-4 text-left transition-colors ${
                                        selected
                                            ? "border-clay-purple bg-white shadow-clay-sm"
                                            : "border-clay-line bg-white/80 hover:bg-clay-peach/30"
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-3">
                                        <p className="text-sm font-semibold text-clay-navy">
                                            {address.recipientName}
                                        </p>
                                        {address.defaultAddress ? (
                                            <span className="rounded-full bg-clay-butter px-2.5 py-0.5 text-[11px] font-semibold text-clay-navy">
                                                기본
                                            </span>
                                        ) : null}
                                    </div>
                                    <p className="mt-1 text-sm text-clay-muted">{address.phoneNumber}</p>
                                    <p className="mt-2 text-sm leading-5 text-clay-navy">
                                        {formatShippingAddressLine(address)}
                                    </p>
                                </button>
                            </li>
                        );
                    })}
                </ul>
                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                    <Button variant="secondary" className="flex-1" onClick={onManage}>
                        배송지 관리
                    </Button>
                    <Button variant="primary" className="flex-1" onClick={onClose}>
                        선택 완료
                    </Button>
                </div>
            </div>
        </div>
    );
}
