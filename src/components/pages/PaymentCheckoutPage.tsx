"use client";

import Image from "next/image";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { Label } from "@/components/atoms/Label";
import { Radio } from "@/components/atoms/Radio";
import { Text } from "@/components/atoms/Text";
import { AgreementField } from "@/components/molecules/AgreementField";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import { PaymentAddressPickerDialog } from "@/components/organisms/PaymentAddressPickerDialog";
import { PaymentCheckoutTemplate } from "@/components/templates/PaymentCheckoutTemplate";
import { formatShippingAddressLine } from "@/features/address/model/ShippingAddress";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import {
    completePurchasePayment,
    getChatPurchasePaymentPhase,
} from "@/features/chat/api/GetChatList";
import { CHAT_PURCHASE_PHASE, getChatHref } from "@/features/chat/model/Chat";
import { saveOrderBuyerShippingAddress } from "@/features/order/api/TradeActionApi";
import { getOrderDetailHref, ORDER_TAB } from "@/features/order/model/Order";
import {
    getPaymentCheckout,
    isPaymentCheckoutAuthError,
    recordPaymentSubmission,
    reloadPaymentCheckoutAddresses,
} from "@/features/payment/api/GetPaymentCheckout";
import { createPayment, isPaymentDetailConfigured } from "@/features/payment/api/PaymentApi";
import {
    PAYMENT_TERMS_CODE,
    PAYMENT_TERMS_VERSION,
    ensurePaymentIdempotencyKey,
    isPaymentTradeUuid,
    replacePaymentIdempotencyKeyIfCurrent,
    savePaymentAttemptUuid,
    toPaymentApiMethodCode,
} from "@/features/payment/model/PaymentCreate";
import {
    PAYMENT_AGREEMENTS,
    PAYMENT_METHOD,
    PAYMENT_METHOD_OPTIONS,
    areRequiredAgreementsChecked,
    formatFeeRate,
    getPaymentCheckoutHref,
    validateCustomsCode,
    type PaymentAgreementId,
    type PaymentCheckout,
    type PaymentMethod,
} from "@/features/payment/model/PaymentCheckout";
import { formatUsd } from "@/features/product/model/Product";

type PaymentCheckoutPageProps = {
    purchaseUuid: string;
};

type AgreementState = Record<PaymentAgreementId, boolean>;

function createEmptyAgreements(): AgreementState {
    return {
        safetyPay: false,
        privacy: false,
        escrow: false,
    };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="clay-panel rounded-clay p-5 sm:p-6">
            <h2 className="text-sm font-semibold tracking-wide text-clay-muted">{title}</h2>
            <div className="mt-4 flex flex-col gap-4">{children}</div>
        </section>
    );
}

export function PaymentCheckoutPage({ purchaseUuid }: PaymentCheckoutPageProps) {
    const router = useRouter();
    const { member, clearDisplayMember } = useMemberSession();
    const memberId = member?.memberId?.trim() ?? "";
    const nextPath = getPaymentCheckoutHref(purchaseUuid);
    const [checkout, setCheckout] = useState<PaymentCheckout | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [addressId, setAddressId] = useState("");
    // 사용자가 피커에서 직접 고른 주소만 true. 자동 선택이면 기본 주소 변경을 따라간다.
    const [addressSelectedManually, setAddressSelectedManually] = useState(false);
    const [customsCode, setCustomsCode] = useState("");
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PAYMENT_METHOD.CARD);
    const [agreements, setAgreements] = useState<AgreementState>(createEmptyAgreements);
    const [addressPickerOpen, setAddressPickerOpen] = useState(false);
    const [loginOpen, setLoginOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [notice, setNotice] = useState("");
    const [fieldError, setFieldError] = useState("");
    const [paymentApiReady, setPaymentApiReady] = useState(false);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            const ready = await isPaymentDetailConfigured();

            if (!cancelled) {
                setPaymentApiReady(ready);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;

        async function loadCheckout() {
            if (!member) {
                setCheckout(null);
                setLoading(false);
                setLoadError("로그인이 필요합니다.");
                setLoginOpen(true);
                return;
            }

            if (!memberId) {
                setCheckout(null);
                setLoading(false);
                setLoadError("회원 정보가 없어 배송지를 불러오지 못했어요. 다시 로그인해 주세요.");
                setLoginOpen(true);
                return;
            }

            setLoading(true);
            setLoadError("");
            setLoginOpen(false);

            try {
                // 배송지는 배송지 관리 API 목록·기본 배송지를 그대로 쓴다.
                const result = await getPaymentCheckout(purchaseUuid, memberId);

                if (cancelled) {
                    return;
                }

                setCheckout(result);
                setAddressId(result.defaultAddressId);
                setAddressSelectedManually(false);
                setCustomsCode(result.customsCode);
                if (result.lockShippingToOrder) {
                    setPaymentMethod(PAYMENT_METHOD.CARD);
                }
                setLoginOpen(false);
            } catch (error) {
                if (cancelled) {
                    return;
                }

                const detail =
                    error instanceof Error ? error.message : "결제 정보를 불러오지 못했어요.";

                if (isPaymentCheckoutAuthError(error) || detail === AUTH_SESSION_EXPIRED_MESSAGE) {
                    clearDisplayMember();
                    setCheckout(null);
                    setAddressId("");
                    setAddressSelectedManually(false);
                    setCustomsCode("");
                    setAgreements(createEmptyAgreements());
                    setLoadError(detail);
                    router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
                    return;
                }

                setCheckout(null);
                setLoadError(detail);
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        void loadCheckout();

        return () => {
            cancelled = true;
        };
    }, [clearDisplayMember, member, memberId, nextPath, purchaseUuid, router]);

    const checkoutReady = Boolean(checkout);

    useEffect(() => {
        if (!memberId || !checkoutReady) {
            return;
        }

        let cancelled = false;

        const storedOrderAddress = checkout?.orderShippingAddress?.trim() ?? "";
        const hasStoredOrderAddress =
            Boolean(checkout?.lockShippingToOrder) &&
            storedOrderAddress !== "" &&
            storedOrderAddress !== "-";

        if (hasStoredOrderAddress) {
            return () => {
                cancelled = true;
            };
        }

        // 배송지 관리에서 돌아온 뒤 기본 배송지·목록을 다시 맞춘다.
        async function syncAddresses() {
            try {
                const next = await reloadPaymentCheckoutAddresses(memberId);

                if (cancelled) {
                    return;
                }

                setCheckout((prev) =>
                    prev
                        ? {
                              ...prev,
                              addresses: next.addresses,
                              defaultAddressId: next.defaultAddressId,
                          }
                        : prev,
                );

                // 직접 고른 주소가 목록에 남아 있으면 유지하고, 자동 선택이면 기본 주소를 따른다.
                let keepManualSelection = false;
                setAddressId((current) => {
                    if (
                        addressSelectedManually &&
                        next.addresses.some((address) => address.id === current)
                    ) {
                        keepManualSelection = true;
                        return current;
                    }

                    return next.defaultAddressId;
                });

                if (addressSelectedManually && !keepManualSelection) {
                    setAddressSelectedManually(false);
                }
            } catch (error) {
                if (cancelled) {
                    return;
                }

                const detail =
                    error instanceof Error ? error.message : "배송지를 다시 불러오지 못했어요.";

                // expired·unauthorized·member_mismatch 모두 체크아웃을 비우고 다시 로그인한다.
                if (isPaymentCheckoutAuthError(error) || detail === AUTH_SESSION_EXPIRED_MESSAGE) {
                    clearDisplayMember();
                    setCheckout(null);
                    setAddressId("");
                    setAddressSelectedManually(false);
                    setCustomsCode("");
                    setAgreements(createEmptyAgreements());
                    setLoadError(detail);
                    router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
                }
            }
        }

        function handleFocus() {
            void syncAddresses();
        }

        function handleVisibility() {
            if (document.visibilityState === "visible") {
                void syncAddresses();
            }
        }

        window.addEventListener("focus", handleFocus);
        document.addEventListener("visibilitychange", handleVisibility);

        return () => {
            cancelled = true;
            window.removeEventListener("focus", handleFocus);
            document.removeEventListener("visibilitychange", handleVisibility);
        };
    }, [
        addressSelectedManually,
        checkout?.lockShippingToOrder,
        checkout?.orderShippingAddress,
        checkoutReady,
        clearDisplayMember,
        memberId,
        nextPath,
        router,
    ]);

    const selectedAddress = useMemo(
        () => checkout?.addresses.find((address) => address.id === addressId) ?? null,
        [addressId, checkout],
    );
    const lockShippingToOrder = Boolean(checkout?.lockShippingToOrder);
    const storedOrderAddress = checkout?.orderShippingAddress?.trim() ?? "";
    const lockToStoredOrderAddress =
        lockShippingToOrder && storedOrderAddress !== "" && storedOrderAddress !== "-";
    // 결제 UUID가 있는데 저장된 구매자 배송지가 없으면 배송지를 바꿔도 저장·결제를 열 수 없다.
    const paymentAddressLockedWithoutStore = Boolean(
        checkout?.paymentUuid && !lockToStoredOrderAddress,
    );
    const canChangeShippingAddress = !lockToStoredOrderAddress && !paymentAddressLockedWithoutStore;
    // 실거래는 저장된 주문 배송지 또는 주소록 기본·선택 배송지가 있으면 결제하기를 연다.
    const hasShippingAddress = lockToStoredOrderAddress || Boolean(selectedAddress);
    const hasRequiredAgreements = areRequiredAgreementsChecked(agreements);
    const livePaymentReady = !lockShippingToOrder || paymentApiReady;
    const paymentMethodOptions = lockShippingToOrder
        ? PAYMENT_METHOD_OPTIONS.filter((option) => option.value === PAYMENT_METHOD.CARD)
        : PAYMENT_METHOD_OPTIONS;
    // 목업은 배송지 선택, 실거래는 저장 배송지 또는 주소록 배송지·결제 API·필수 약관이 있어야 켠다.
    const canPay =
        Boolean(checkout) &&
        hasShippingAddress &&
        hasRequiredAgreements &&
        livePaymentReady &&
        !paymentAddressLockedWithoutStore &&
        !submitting;

    function updateAgreement(id: PaymentAgreementId, checked: boolean) {
        setAgreements((prev) => ({ ...prev, [id]: checked }));
    }

    async function handlePay() {
        if (submitting) {
            return;
        }

        if (!canPay) {
            if (paymentAddressLockedWithoutStore) {
                setFieldError("결제가 연결된 거래는 저장된 구매자 배송지로만 결제할 수 있어요.");
            } else if (!hasShippingAddress) {
                setFieldError("배송지를 선택해 주세요.");
            } else if (!hasRequiredAgreements) {
                setFieldError("필수 약관에 동의해 주세요.");
            } else if (lockShippingToOrder && !paymentApiReady) {
                setFieldError("결제 서비스가 아직 준비되지 않아 실거래 결제를 진행할 수 없어요.");
            }
            return;
        }

        if (!member) {
            setLoginOpen(true);
            return;
        }

        if (!checkout || !hasShippingAddress) {
            return;
        }

        const customsError = validateCustomsCode(customsCode);

        if (customsError) {
            setFieldError(customsError);
            return;
        }

        setFieldError("");
        setNotice("");
        setSubmitting(true);

        try {
            // 실거래 UUID는 Stripe만 쓴다. API가 없으면 목업 완료로 넘어가지 않는다.
            if (isPaymentTradeUuid(checkout.purchaseUuid)) {
                if (!paymentApiReady) {
                    setFieldError(
                        "결제 서비스가 아직 준비되지 않아 실거래 결제를 진행할 수 없어요.",
                    );
                    setSubmitting(false);
                    return;
                }

                if (paymentMethod !== PAYMENT_METHOD.CARD) {
                    setFieldError("지금은 신용/체크카드만 지원해요.");
                    setSubmitting(false);
                    return;
                }

                // 실거래는 선택한 구매자 배송지를 거래에 저장한 뒤, 저장된 주소가 확인될 때만 결제한다.
                // 결제 UUID가 이미 있으면 배송지를 다시 저장하지 않고, 저장된 주소가 있을 때만 이어간다.
                if (!lockToStoredOrderAddress && checkout.paymentUuid) {
                    setFieldError(
                        "결제가 연결된 거래는 저장된 구매자 배송지로만 결제할 수 있어요.",
                    );
                    setSubmitting(false);
                    return;
                }

                if (!lockToStoredOrderAddress) {
                    if (!memberId || !selectedAddress) {
                        setFieldError("배송지를 선택해 주세요.");
                        setSubmitting(false);
                        return;
                    }

                    const saved = await saveOrderBuyerShippingAddress({
                        tradeId: checkout.purchaseUuid,
                        addressId: selectedAddress.id,
                        memberId,
                    });

                    if (!saved.ok) {
                        if (saved.expired || saved.message.includes("로그인")) {
                            clearDisplayMember();
                            setLoginOpen(true);
                        }

                        if (saved.addressMismatch) {
                            try {
                                const refreshed = await getPaymentCheckout(
                                    checkout.purchaseUuid,
                                    memberId,
                                );
                                setCheckout(refreshed);
                            } catch {
                                // 저장된 배송지를 다시 못 읽어도 결제는 멈추고 안내를 남긴다.
                            }
                        }

                        setFieldError(saved.message);
                        setSubmitting(false);
                        return;
                    }

                    const refreshed = await getPaymentCheckout(checkout.purchaseUuid, memberId);
                    const refreshedAddress = refreshed.orderShippingAddress?.trim() ?? "";

                    setCheckout(refreshed);

                    if (refreshedAddress === "" || refreshedAddress === "-") {
                        setFieldError("거래에 저장된 구매자 배송지를 확인하지 못했어요.");
                        setSubmitting(false);
                        return;
                    }
                }

                let idempotencyKey = ensurePaymentIdempotencyKey(checkout.purchaseUuid);
                let created = await createPayment({
                    tradeUuid: checkout.purchaseUuid,
                    methodCode: toPaymentApiMethodCode(paymentMethod),
                    termsCode: PAYMENT_TERMS_CODE,
                    termsVersion: PAYMENT_TERMS_VERSION,
                    termsAgreed: true,
                    idempotencyKey,
                });

                // 409/4905만 신규 키 신호다. 저장된 키가 이번 실패 요청과 같을 때만 한 번 재요청한다.
                if (!created.ok && created.retryWithNewKey) {
                    const nextKey = replacePaymentIdempotencyKeyIfCurrent(
                        checkout.purchaseUuid,
                        idempotencyKey,
                    );

                    if (nextKey) {
                        idempotencyKey = nextKey;
                        created = await createPayment({
                            tradeUuid: checkout.purchaseUuid,
                            methodCode: toPaymentApiMethodCode(paymentMethod),
                            termsCode: PAYMENT_TERMS_CODE,
                            termsVersion: PAYMENT_TERMS_VERSION,
                            termsAgreed: true,
                            idempotencyKey,
                        });
                    }
                }

                if (!created.ok) {
                    if (
                        created.message === AUTH_SESSION_EXPIRED_MESSAGE ||
                        created.message.includes("로그인")
                    ) {
                        clearDisplayMember();
                        setLoginOpen(true);
                    }

                    setFieldError(created.message);
                    setSubmitting(false);
                    return;
                }

                savePaymentAttemptUuid(checkout.purchaseUuid, created.payment.paymentUuid);
                setNotice("결제 페이지로 이동해요.");
                window.location.assign(created.payment.checkoutUrl);
                return;
            }

            if (!checkout.roomId || !selectedAddress) {
                setFieldError("유효한 구매 요청을 찾을 수 없습니다.");
                setSubmitting(false);
                return;
            }

            const chatHref = getChatHref(checkout.roomId);
            const phase = getChatPurchasePaymentPhase(checkout.roomId, checkout.purchaseUuid);

            // 이미 결제한 구매는 최초 제출값을 유지하고 완료 안내만 다시 보여 준다.
            if (phase === CHAT_PURCHASE_PHASE.PAID) {
                setNotice("이미 결제가 완료된 구매예요. 채팅으로 이동합니다.");
                window.setTimeout(() => {
                    router.push(chatHref);
                }, 600);
                return;
            }

            if (phase !== CHAT_PURCHASE_PHASE.ACCEPTED) {
                setFieldError("결제할 수 있는 구매 요청이 없어요.");
                setSubmitting(false);
                return;
            }

            // 목업 purchaseId(비 UUID)만 기존 프로토타입 완료 흐름을 쓴다.
            recordPaymentSubmission({
                purchaseUuid: checkout.purchaseUuid,
                addressId: selectedAddress.id,
                paymentMethod,
                roomId: checkout.roomId,
            });

            const chatResult = completePurchasePayment(checkout.roomId, checkout.purchaseUuid);

            if (chatResult === null) {
                setFieldError("결제 완료 기록을 남기지 못했어요. 채팅 상태를 확인해 주세요.");
                setSubmitting(false);
                return;
            }

            setNotice("결제가 완료되었어요. 채팅으로 이동합니다.");

            // submitting은 이동 전까지 유지해 중복 결제를 막는다.
            window.setTimeout(() => {
                router.push(chatHref);
            }, 600);
        } catch {
            setFieldError("결제 요청에 실패했어요. 다시 시도해 주세요.");
            setSubmitting(false);
        }
    }

    const backHref = checkout?.roomId ? getChatHref(checkout.roomId) : "/orders?tab=buy";
    const backLabel = checkout?.roomId ? "채팅으로 돌아가기" : "구매 내역으로";

    if (loading) {
        return (
            <PaymentCheckoutTemplate
                backHref={backHref}
                backLabel={backLabel}
                description="결제 정보를 불러오는 중이에요."
            >
                <p className="text-sm text-clay-muted">잠시만 기다려 주세요.</p>
            </PaymentCheckoutTemplate>
        );
    }

    if (!checkout) {
        return (
            <PaymentCheckoutTemplate backHref="/orders?tab=buy" backLabel="구매 내역으로">
                <p className="text-sm text-clay-purple">{loadError || "결제 정보가 없어요."}</p>
                {loginOpen ? (
                    <LoginRequiredDialog
                        message="로그인이 필요한 서비스입니다."
                        cancelLabel="취소"
                        confirmLabel="확인"
                        onCancel={() => setLoginOpen(false)}
                        onConfirm={() => {
                            router.push(`/login?next=${encodeURIComponent(nextPath)}`);
                        }}
                    />
                ) : null}
            </PaymentCheckoutTemplate>
        );
    }

    return (
        <>
            <PaymentCheckoutTemplate
                backHref={backHref}
                backLabel={backLabel}
                description={
                    paymentAddressLockedWithoutStore
                        ? "결제가 연결된 거래는 이 화면에서 배송지를 바꿀 수 없습니다. 주문 상세에서 거래 상태를 확인해 주세요."
                        : lockToStoredOrderAddress
                          ? "주문에 저장된 배송지를 확인합니다. 필수 약관에 동의해야 결제가 가능합니다."
                          : "기본 배송지를 불러옵니다. 필수 약관에 동의해야 결제가 가능합니다."
                }
                actions={
                    <>
                        {paymentAddressLockedWithoutStore ? (
                            <Button
                                variant="secondary"
                                className="flex-1"
                                href={getOrderDetailHref(checkout.purchaseUuid, {
                                    tab: ORDER_TAB.BUY,
                                    paymentUuid: checkout.paymentUuid,
                                })}
                            >
                                주문 상세
                            </Button>
                        ) : null}
                        {canChangeShippingAddress ? (
                            <Button
                                variant="secondary"
                                className="flex-1"
                                onClick={() => {
                                    if (checkout.addresses.length === 0) {
                                        router.push("/mypage/addresses");
                                        return;
                                    }

                                    setAddressPickerOpen(true);
                                }}
                            >
                                {checkout.addresses.length === 0 ? "배송지 등록" : "배송지 수정"}
                            </Button>
                        ) : null}
                        <Button
                            variant="primary"
                            className={`flex-1 ${canPay ? "" : "pointer-events-none opacity-40"}`}
                            disabled={!canPay}
                            onClick={() => {
                                void handlePay();
                            }}
                        >
                            {submitting ? "결제 준비 중" : "결제하기"}
                        </Button>
                    </>
                }
            >
                {notice ? (
                    <p className="rounded-2xl bg-clay-butter/80 px-4 py-3 text-sm text-clay-navy">
                        {notice}
                    </p>
                ) : null}
                {lockShippingToOrder && !paymentApiReady ? (
                    <p className="text-sm text-clay-purple">
                        결제 서비스가 아직 준비되지 않아 실거래 결제를 진행할 수 없어요.
                    </p>
                ) : null}
                {paymentAddressLockedWithoutStore ? (
                    <p className="text-sm text-clay-purple">
                        결제가 이미 연결된 거래예요. 저장된 구매자 배송지가 있어야 결제를 이어갈 수
                        있어요.
                    </p>
                ) : null}
                {fieldError ? <p className="text-sm text-clay-purple">{fieldError}</p> : null}

                <Section title="주문 상품">
                    <div className="flex gap-4">
                        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-[20px] bg-gradient-to-br from-clay-peach/40 to-clay-lavender/30">
                            {checkout.product.imageUrl ? (
                                <Image
                                    src={checkout.product.imageUrl}
                                    alt={checkout.product.title}
                                    fill
                                    sizes="96px"
                                    className="object-cover"
                                />
                            ) : null}
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold leading-5 text-clay-navy">
                                {checkout.product.title}
                            </p>
                            <p className="mt-2 text-lg font-bold tabular-nums text-clay-navy">
                                {formatUsd(checkout.product.price)}
                            </p>
                        </div>
                    </div>
                </Section>

                <Section title="배송지">
                    {lockToStoredOrderAddress ? (
                        <div className="rounded-2xl border border-clay-line bg-white/80 px-4 py-4">
                            {checkout.orderShippingRecipientName ? (
                                <p className="text-sm font-semibold text-clay-navy">
                                    {checkout.orderShippingRecipientName}
                                </p>
                            ) : null}
                            <p className="mt-2 text-sm leading-5 text-clay-navy">
                                {storedOrderAddress}
                            </p>
                            <p className="mt-2 text-xs text-clay-muted">
                                주문에 저장된 배송지를 그대로 사용해요.
                            </p>
                        </div>
                    ) : paymentAddressLockedWithoutStore ? (
                        <div className="flex flex-col gap-3">
                            <p className="text-sm text-clay-purple">
                                저장된 구매자 배송지가 없어 이 화면에서 결제를 이어갈 수 없어요.
                                주문 상세에서 거래 상태를 확인해 주세요.
                            </p>
                            <Button
                                variant="secondary"
                                className="self-start"
                                href={getOrderDetailHref(checkout.purchaseUuid, {
                                    tab: ORDER_TAB.BUY,
                                    paymentUuid: checkout.paymentUuid,
                                })}
                            >
                                주문 상세 확인
                            </Button>
                        </div>
                    ) : selectedAddress ? (
                        <div className="rounded-2xl border border-clay-line bg-white/80 px-4 py-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-semibold text-clay-navy">
                                    {selectedAddress.recipientName}
                                </p>
                                {selectedAddress.defaultAddress ? (
                                    <span className="rounded-full bg-clay-butter px-2.5 py-0.5 text-[11px] font-semibold text-clay-navy">
                                        기본
                                    </span>
                                ) : null}
                            </div>
                            <p className="mt-1 text-sm text-clay-muted">
                                {selectedAddress.phoneNumber}
                            </p>
                            <p className="mt-2 text-sm leading-5 text-clay-navy">
                                {formatShippingAddressLine(selectedAddress)}
                            </p>
                            {lockShippingToOrder && canChangeShippingAddress ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    결제 전에 이 배송지를 거래에 저장한 뒤, 저장된 주소로 결제를
                                    진행해요.
                                </p>
                            ) : null}
                        </div>
                    ) : (
                        <div className="flex flex-col gap-3">
                            <p className="text-sm text-clay-purple">
                                등록된 배송지가 없어요. 배송지 관리에서 기본 배송지를 등록해 주세요.
                            </p>
                            <Button
                                variant="secondary"
                                className="self-start"
                                href="/mypage/addresses"
                            >
                                배송지 관리로 이동
                            </Button>
                        </div>
                    )}
                </Section>

                <Section title="통관번호 (선택)">
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="customs-code">개인통관고유부호</Label>
                        <Input
                            id="customs-code"
                            variant="field"
                            value={customsCode}
                            onChange={setCustomsCode}
                            placeholder="필요할 때만 입력해 주세요 (선택)"
                            readOnly={lockShippingToOrder}
                        />
                        <p className="text-xs text-clay-muted">
                            {lockShippingToOrder
                                ? "주문에 저장된 통관번호를 보여 줘요."
                                : "통관번호는 필수가 아니며, 입력하지 않아도 결제할 수 있어요."}
                        </p>
                    </div>
                </Section>

                <Section title="결제 수단">
                    <Text variant="caption" className="text-sm tracking-normal text-clay-muted">
                        안전결제만 이용할 수 있어요.
                    </Text>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {paymentMethodOptions.map((option) => (
                            <Radio
                                key={option.value}
                                name="payment-method"
                                value={option.value}
                                checked={paymentMethod === option.value}
                                label={option.label}
                                disabled={
                                    lockShippingToOrder && option.value !== PAYMENT_METHOD.CARD
                                }
                                onChange={(value) => setPaymentMethod(value as PaymentMethod)}
                            />
                        ))}
                    </div>
                    {lockShippingToOrder ? (
                        <p className="text-xs text-clay-muted">신용/체크카드만 선택할 수 있어요.</p>
                    ) : null}
                </Section>

                <Section title="결제 금액">
                    <dl className="flex flex-col gap-3 text-sm">
                        <div className="flex items-center justify-between gap-3">
                            <dt className="text-clay-muted">상품 금액</dt>
                            <dd className="tabular-nums text-clay-navy">
                                {formatUsd(checkout.amount.productAmount)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <dt className="text-clay-muted">배송비</dt>
                            <dd className="tabular-nums text-clay-navy">
                                {formatUsd(checkout.amount.shippingFee)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <dt className="text-clay-muted">
                                수수료 ({formatFeeRate(checkout.amount.feeRate)}
                                {checkout.amount.membershipApplied ? ", 멤버십 적용" : ""})
                            </dt>
                            <dd className="tabular-nums text-clay-navy">
                                {formatUsd(checkout.amount.feeAmount)}
                            </dd>
                        </div>
                        <p className="text-xs leading-5 text-clay-muted">
                            수수료는 판매자 정산에서 차감되며, 구매자 결제액에는 포함되지 않아요.
                        </p>
                        <div className="flex items-center justify-between gap-3 border-t border-clay-line pt-3">
                            <dt className="font-semibold text-clay-navy">총 결제 금액</dt>
                            <dd className="text-lg font-bold tabular-nums text-clay-navy">
                                {formatUsd(checkout.amount.payAmount)}
                            </dd>
                        </div>
                    </dl>
                </Section>

                <Section title="약관 동의">
                    {PAYMENT_AGREEMENTS.map((item) => (
                        <AgreementField
                            key={item.id}
                            id={`payment-agree-${item.id}`}
                            label={item.label}
                            checked={agreements[item.id]}
                            onChange={(checked) => updateAgreement(item.id, checked)}
                        />
                    ))}
                    <p className="text-xs text-clay-muted">
                        {paymentAddressLockedWithoutStore
                            ? "결제가 연결된 거래는 저장된 구매자 배송지가 있을 때만 결제할 수 있어요."
                            : lockToStoredOrderAddress
                              ? "주문에 저장된 배송지가 있고 필수 약관에 모두 동의해야 결제하기 버튼이 활성화돼요."
                              : "배송지를 선택하고 필수 약관에 모두 동의해야 결제하기 버튼이 활성화돼요."}
                    </p>
                </Section>
            </PaymentCheckoutTemplate>

            {addressPickerOpen && canChangeShippingAddress ? (
                <PaymentAddressPickerDialog
                    addresses={checkout.addresses}
                    selectedId={addressId}
                    onSelect={(id) => {
                        setAddressSelectedManually(true);
                        setAddressId(id);
                    }}
                    onClose={() => setAddressPickerOpen(false)}
                    onManage={() => {
                        setAddressPickerOpen(false);
                        router.push("/mypage/addresses");
                    }}
                />
            ) : null}

            {loginOpen ? (
                <LoginRequiredDialog
                    message="로그인이 필요한 서비스입니다."
                    cancelLabel="취소"
                    confirmLabel="확인"
                    onCancel={() => setLoginOpen(false)}
                    onConfirm={() => {
                        router.push(`/login?next=${encodeURIComponent(nextPath)}`);
                    }}
                />
            ) : null}
        </>
    );
}
