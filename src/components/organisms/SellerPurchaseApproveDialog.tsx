"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Select } from "@/components/atoms/Select";
import { FormField } from "@/components/molecules/FormField";
import { listPayoutAccounts } from "@/features/account/api/PayoutAccountApi";
import { listShippingAddresses } from "@/features/address/api/ShippingAddressApi";
import {
    formatShippingAddressLine,
    type ShippingAddress,
} from "@/features/address/model/ShippingAddress";
import {
    formatBankAccountLabel,
    isVerifiedPayoutAccount,
    type BankAccount,
} from "@/features/account/model/BankAccount";
import {
    calcSellerPayout,
    formatSellerFeeRate,
    type SellerPayoutSummary,
} from "@/features/chat/model/SellerPurchaseApprove";
import { isChatRoomUuid } from "@/features/chat/model/ChatRoomId";
import { getOrderTradeSnapshot } from "@/features/order/api/TradeActionApi";
import { formatUsd } from "@/features/product/model/Product";

export type SellerPurchaseApproveConfirm = {
    addressId: string;
    accountId: string;
    payout: SellerPayoutSummary;
};

type SellerPurchaseApproveDialogProps = {
    memberScope: string;
    memberId: string;
    purchaseId?: string;
    productTitle: string;
    productPrice: number;
    submitting?: boolean;
    onClose: () => void;
    onConfirm: (selection: SellerPurchaseApproveConfirm) => void;
};

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
].join(", ");

function hasAccountFieldValue(value: string): boolean {
    return value.trim() !== "";
}

function getIncompleteBankAccountFields(account: BankAccount | undefined): string[] {
    if (!account) {
        return ["인증된 정산 계좌"];
    }

    if (!isVerifiedPayoutAccount(account)) {
        return ["인증된 정산 계좌"];
    }

    const missing: string[] = [];

    if (!hasAccountFieldValue(account.bankName) && !hasAccountFieldValue(account.last4)) {
        missing.push("계좌 정보");
    }

    return missing;
}

export function SellerPurchaseApproveDialog({
    memberScope: _memberScope,
    memberId,
    purchaseId,
    productTitle,
    productPrice,
    submitting = false,
    onClose,
    onConfirm,
}: SellerPurchaseApproveDialogProps) {
    const titleId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
    const [accounts, setAccounts] = useState<BankAccount[]>([]);
    const [addressId, setAddressId] = useState("");
    const [accountId, setAccountId] = useState("");
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [tradeLoadFailed, setTradeLoadFailed] = useState(false);
    const [displayTitle, setDisplayTitle] = useState(productTitle);
    const [displayPrice, setDisplayPrice] = useState(productPrice);

    // 멤버십 API 연동 전: 일반 수수료(10%)로 실수령을 보여 준다.
    const payout = useMemo(() => calcSellerPayout(displayPrice, false), [displayPrice]);
    const liveApprove = isChatRoomUuid(purchaseId?.trim() ?? "");
    const selectedAccount = accounts.find((account) => account.id === accountId);
    const incompleteAccountFields = getIncompleteBankAccountFields(selectedAccount);
    const hasCompleteAccount =
        Boolean(accountId) && Boolean(selectedAccount) && incompleteAccountFields.length === 0;
    const canConfirm =
        Boolean(addressId && hasCompleteAccount) &&
        !submitting &&
        !loading &&
        !tradeLoadFailed;

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        const dialog = dialogRef.current;
        const previous =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const releaseInert = dialog ? holdBackgroundInert(dialog) : undefined;

        // 열릴 때 포커스를 다이얼로그 안으로 옮긴다.
        const firstFocusable = dialog?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
        firstFocusable?.focus();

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

            const focusable = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
                (element) => !element.hasAttribute("disabled"),
            );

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

    useEffect(() => {
        let cancelled = false;

        async function loadOptions() {
            setLoading(true);
            setLoadError("");
            setTradeLoadFailed(false);

            const tradeId = purchaseId?.trim() ?? "";
            const shouldLoadTrade = isChatRoomUuid(tradeId);
            const [addressResult, accountResult, tradeResult] = await Promise.all([
                listShippingAddresses(memberId),
                listPayoutAccounts(memberId),
                shouldLoadTrade
                    ? getOrderTradeSnapshot(tradeId)
                    : Promise.resolve({
                          ok: true as const,
                          productTitle,
                          productPrice,
                      }),
            ]);

            if (cancelled) {
                return;
            }

            let nextError = "";

            if (shouldLoadTrade) {
                if (!tradeResult.ok) {
                    setDisplayTitle(productTitle);
                    setDisplayPrice(productPrice);
                    setTradeLoadFailed(true);
                    nextError = tradeResult.message;
                } else {
                    setDisplayTitle(tradeResult.productTitle.trim() || productTitle);
                    setDisplayPrice(tradeResult.productPrice);
                }
            } else {
                setDisplayTitle(productTitle);
                setDisplayPrice(productPrice);
            }

            const nextAccounts = accountResult.ok
                ? accountResult.data.accounts.filter((account) => isVerifiedPayoutAccount(account))
                : [];
            const defaultAccountId =
                nextAccounts.find((account) => account.defaultAccount)?.id ??
                nextAccounts[0]?.id ??
                "";

            if (!addressResult.ok) {
                setAddresses([]);
                setAccounts(nextAccounts);
                setAddressId("");
                setAccountId(defaultAccountId);
                const optionError = accountResult.ok
                    ? addressResult.message
                    : `${addressResult.message} / ${accountResult.message}`;
                setLoadError(nextError ? `${nextError} / ${optionError}` : optionError);
                setLoading(false);
                return;
            }

            if (!accountResult.ok) {
                nextError = nextError
                    ? `${nextError} / ${accountResult.message}`
                    : accountResult.message;
            }

            setLoadError(nextError);

            const nextAddresses = addressResult.data.addresses;
            const defaultAddressId =
                nextAddresses.find((address) => address.defaultAddress)?.id ??
                nextAddresses[0]?.id ??
                "";

            setAddresses(nextAddresses);
            setAccounts(nextAccounts);
            setAddressId(defaultAddressId);
            setAccountId(defaultAccountId);
            setLoading(false);
        }

        void loadOptions();

        return () => {
            cancelled = true;
        };
    }, [memberId, productPrice, productTitle, purchaseId]);

    const addressOptions = [
        { value: "", label: "발송지를 선택해 주세요" },
        ...addresses.map((address) => ({
            value: address.id,
            label: `${address.recipientName} · ${formatShippingAddressLine(address)}${
                address.defaultAddress ? " · 기본" : ""
            }`,
        })),
    ];

    const accountOptions = [
        { value: "", label: "계좌를 선택해 주세요" },
        ...accounts.map((account) => ({
            value: account.id,
            label: formatBankAccountLabel(account),
        })),
    ];

    return (
        <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#1c1917]/40 px-4 py-6 sm:items-center"
            onClick={onClose}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="max-h-[min(92vh,720px)] w-full max-w-lg overflow-y-auto clay-panel rounded-t-clay p-5 sm:rounded-clay sm:p-6"
                onClick={(event) => event.stopPropagation()}
            >
                <h2 id={titleId} className="text-lg font-semibold text-clay-navy">
                    판매 승인
                </h2>
                <p className="mt-1 text-sm leading-6 text-clay-muted">
                    {liveApprove
                        ? "발송지를 확인하면 구매자에게 결제 금액이 적힌 요청이 전송됩니다. 정산은 기본 인증 계좌로 진행됩니다."
                        : "정산 계좌와 발송지를 확인하면 구매자에게 결제 금액이 적힌 요청이 전송됩니다."}
                </p>
                <p className="mt-3 text-sm font-medium text-clay-navy">{displayTitle}</p>

                {loading ? (
                    <p className="mt-5 text-sm text-clay-muted">불러오는 중이에요.</p>
                ) : (
                    <div className="mt-5 flex flex-col gap-4">
                        <section className="grid gap-3 rounded-2xl bg-clay-peach/25 p-4 sm:grid-cols-3">
                            <PayoutItem label="상품 금액" value={formatUsd(payout.productAmount)} />
                            <PayoutItem
                                label={`수수료 ${formatSellerFeeRate(payout.feeRate)}`}
                                value={formatUsd(payout.feeAmount)}
                            />
                            <PayoutItem
                                label="실수령 예상"
                                value={formatUsd(payout.payoutAmount)}
                            />
                        </section>

                        <FormField id="seller-approve-address" label="발송지(주소)">
                            <Select
                                id="seller-approve-address"
                                variant="field"
                                ariaLabel="발송지 선택"
                                value={addressId}
                                options={addressOptions}
                                onChange={setAddressId}
                            />
                        </FormField>
                        {addresses.length === 0 ? (
                            <p className="text-xs text-clay-muted">
                                등록된 주소가 없어요. 배송지 관리에서 추가해 주세요.
                            </p>
                        ) : null}

                        <FormField id="seller-approve-account" label="정산 계좌">
                            {liveApprove ? (
                                <p
                                    id="seller-approve-account"
                                    className="rounded-2xl border border-clay-line bg-white/80 px-4 py-3 text-sm text-clay-navy"
                                >
                                    {selectedAccount
                                        ? formatBankAccountLabel(selectedAccount)
                                        : "등록된 인증 계좌가 없어요"}
                                </p>
                            ) : (
                                <Select
                                    id="seller-approve-account"
                                    variant="field"
                                    ariaLabel="정산 계좌 선택"
                                    value={accountId}
                                    options={accountOptions}
                                    onChange={setAccountId}
                                />
                            )}
                        </FormField>
                        {accounts.length === 0 ? (
                            <p className="text-xs text-clay-muted">
                                등록된 계좌가 없어요. 계좌 관리에서 추가해 주세요.
                            </p>
                        ) : liveApprove ? (
                            <p className="text-xs text-clay-muted">
                                승인 API는 정산 계좌를 받지 않아, 기본 인증 계좌만 보여 줍니다.
                            </p>
                        ) : null}
                        {accountId && incompleteAccountFields.length > 0 ? (
                            <p className="text-sm text-clay-purple" role="alert">
                                선택한 계좌의 {incompleteAccountFields.join("·")}이(가) 비어 있어요.
                                계좌 관리에서 채워 주세요.
                            </p>
                        ) : null}

                        {loadError ? (
                            <p className="text-sm text-clay-purple">{loadError}</p>
                        ) : null}
                    </div>
                )}

                <div className="mt-5 flex gap-2">
                    <Button variant="secondary" className="flex-1" onClick={onClose}>
                        닫기
                    </Button>
                    <Button
                        variant="primary"
                        className={`flex-1 ${canConfirm ? "" : "pointer-events-none opacity-40"}`}
                        disabled={!canConfirm}
                        onClick={() => {
                            if (!canConfirm) {
                                return;
                            }

                            onConfirm({ addressId, accountId, payout });
                        }}
                    >
                        {submitting ? "승인 중" : "승인하고 결제 요청"}
                    </Button>
                </div>
            </div>
        </div>
    );
}

function PayoutItem({ label, value }: { label: string; value: string }) {
    return (
        <p className="flex flex-col gap-1">
            <span className="text-xs text-clay-muted">{label}</span>
            <span className="text-sm font-semibold tabular-nums text-clay-navy">{value}</span>
        </p>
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
