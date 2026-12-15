"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { Text } from "@/components/atoms/Text";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import { OrderRefundDialog } from "@/components/organisms/OrderRefundDialog";
import { PaymentCheckoutTemplate } from "@/components/templates/PaymentCheckoutTemplate";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { getOrderById } from "@/features/order/api/GetOrderList";
import { ORDER_TAB } from "@/features/order/model/Order";
import {
    cancelPayment,
    createPayment,
    getPaymentDetail,
    getRefundDetail,
    refundPayment,
    type PaymentDetail,
} from "@/features/payment/api/PaymentApi";
import {
    PAYMENT_TERMS_CODE,
    PAYMENT_TERMS_VERSION,
    clearPaymentIdempotencyKeyIfCurrent,
    isOpenPaymentStatus,
    isTerminalPaymentStatus,
    readPaymentIdempotencyKey,
    replacePaymentIdempotencyKeyIfCurrent,
    savePaymentAttemptUuid,
} from "@/features/payment/model/PaymentCreate";
import {
    canRequestPaymentRefund,
    canRetryReadyRefund,
    clearRefundIdempotencyKey,
    ensureRefundIdempotencyKey,
    isOpenRefundStatus,
    isPaymentRefundRequestEnabled,
    isRefundReasonLocked,
    markRefundAttemptSubmitted,
    readRefundAttempt,
    replaceRefundIdempotencyKeyIfFailed,
    resolveRefundRequestReason,
    type RefundDetail,
    type RefundLookupState,
} from "@/features/payment/model/PaymentRefund";
import { formatUsd } from "@/features/product/model/Product";

type PaymentResultPageProps = {
    kind: "success" | "cancel";
};

const PAYMENT_POLL_MAX = 8;
const REFUND_TRADE_POLL_MAX = 8;
const PAYMENT_POLL_INTERVAL_MS = 2500;

function keepRefundedPaymentDetail(
    previous: PaymentDetail | null,
    next: PaymentDetail,
): PaymentDetail {
    if (previous?.status === "REFUNDED" && next.status !== "REFUNDED") {
        return {
            ...next,
            status: previous.status,
            statusLabel: previous.statusLabel,
            refundedAt: next.refundedAt ?? previous.refundedAt,
        };
    }

    return next;
}

function applyRefundedPaymentDetail(detail: PaymentDetail): PaymentDetail {
    if (detail.status === "REFUNDED") {
        return detail;
    }

    return {
        ...detail,
        status: "REFUNDED",
        statusLabel: "환불 완료",
    };
}

export function PaymentResultPage({ kind }: PaymentResultPageProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const paymentUuid = searchParams.get("paymentUuid")?.trim() ?? "";
    const { member, clearDisplayMember } = useMemberSession();
    const [detail, setDetail] = useState<PaymentDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [loginOpen, setLoginOpen] = useState(false);
    const [acting, setActing] = useState(false);
    const [refund, setRefund] = useState<RefundDetail | null>(null);
    const [refundError, setRefundError] = useState("");
    const [refundOpen, setRefundOpen] = useState(false);
    const [refundReloadKey, setRefundReloadKey] = useState(0);
    const [refundLookup, setRefundLookup] = useState<RefundLookupState>("pending");
    const [tradePaymentStatus, setTradePaymentStatus] = useState<string | undefined>();
    const [refundTradePending, setRefundTradePending] = useState(false);
    const [refundTradeTimedOut, setRefundTradeTimedOut] = useState(false);
    const refundStatusRef = useRef("");
    const paymentRefreshRefundUuidRef = useRef("");
    const refundTradeAttemptsRef = useRef(0);
    const detailRef = useRef<PaymentDetail | null>(null);

    function rememberDetail(next: PaymentDetail | null) {
        detailRef.current = next;
        setDetail(next);
    }

    const title = kind === "success" ? "결제 결과 확인" : "결제 취소·중단";
    const description =
        kind === "success"
            ? "결제 상태를 확인하고 있어요."
            : "결제를 이어서 진행하거나 취소할 수 있어요.";

    useEffect(() => {
        let cancelled = false;
        let attempts = 0;
        let timer: number | undefined;

        function scheduleNext(run: () => void) {
            timer = window.setTimeout(run, PAYMENT_POLL_INTERVAL_MS);
        }

        async function loadDetail() {
            if (!member) {
                rememberDetail(null);
                setNotice("");
                setTradePaymentStatus(undefined);
                setRefundTradePending(false);
                setRefundTradeTimedOut(false);
                setLoading(false);
                setError("로그인이 필요합니다.");
                setLoginOpen(true);
                return;
            }

            // 서버 스냅샷이 null이던 동안 열린 로그인 모달은 회원 복원 후 닫는다.
            setLoginOpen(false);

            if (!paymentUuid) {
                rememberDetail(null);
                setNotice("");
                setLoading(false);
                setError("paymentUuid가 없어 결제 상태를 확인할 수 없어요.");
                return;
            }

            if (attempts === 0) {
                // 이미 확인한 환불 완료 원장은 재조회 시작 때 비우지 않는다.
                if (detailRef.current?.status !== "REFUNDED") {
                    rememberDetail(null);
                }

                setNotice("");
                setLoading(true);
                setError("");
                setLoginOpen(false);
            }

            const result = await getPaymentDetail(paymentUuid);

            if (cancelled) {
                return;
            }

            attempts += 1;

            if (!result.ok) {
                if (
                    result.message === AUTH_SESSION_EXPIRED_MESSAGE ||
                    result.message.includes("로그인")
                ) {
                    clearDisplayMember();
                    setLoginOpen(true);
                    rememberDetail(null);
                    setNotice("");
                    setError(result.message);
                    setLoading(false);
                    return;
                }

                // 조회 실패도 횟수에 포함한다. 한도를 넘기면 폴링을 멈춘다.
                if (kind === "success" && attempts < PAYMENT_POLL_MAX) {
                    setError(result.message);
                    setLoading(false);
                    scheduleNext(() => {
                        void loadDetail();
                    });
                    return;
                }

                if (detailRef.current?.status !== "REFUNDED") {
                    rememberDetail(null);
                }

                setError(result.message);
                setLoading(false);
                return;
            }

            rememberDetail(keepRefundedPaymentDetail(detailRef.current, result.detail));
            setError("");

            if (isTerminalPaymentStatus(result.detail.status) && result.detail.tradeUuid) {
                clearPaymentIdempotencyKeyIfCurrent(
                    result.detail.tradeUuid,
                    result.detail.paymentUuid,
                );
            }

            let shouldPollRefundTrade = false;

            if (
                kind === "success" &&
                (result.detail.status === "SUCCEEDED" ||
                    result.detail.status === "REFUNDED" ||
                    detailRef.current?.status === "REFUNDED") &&
                result.detail.tradeUuid
            ) {
                try {
                    const order = await getOrderById(result.detail.tradeUuid, ORDER_TAB.BUY);

                    if (cancelled) {
                        return;
                    }

                    const nextTradePaymentStatus = order?.tradePaymentStatus;
                    setTradePaymentStatus(nextTradePaymentStatus);

                    const waitingRefundTrade =
                        detailRef.current?.status === "REFUNDED" &&
                        nextTradePaymentStatus !== "REFUNDED";

                    if (waitingRefundTrade) {
                        refundTradeAttemptsRef.current += 1;

                        if (refundTradeAttemptsRef.current < REFUND_TRADE_POLL_MAX) {
                            setRefundTradePending(true);
                            setRefundTradeTimedOut(false);
                            shouldPollRefundTrade = true;
                        } else {
                            setRefundTradePending(false);
                            setRefundTradeTimedOut(true);
                        }
                    } else {
                        refundTradeAttemptsRef.current = 0;
                        setRefundTradePending(false);
                        setRefundTradeTimedOut(false);
                    }
                } catch (error) {
                    if (cancelled) {
                        return;
                    }

                    const message =
                        error instanceof Error ? error.message : "거래 상세를 불러오지 못했습니다.";

                    if (message === AUTH_SESSION_EXPIRED_MESSAGE || message.includes("로그인")) {
                        clearDisplayMember();
                        setLoginOpen(true);
                        setError(message);
                        setLoading(false);
                        return;
                    }

                    if (detailRef.current?.status === "REFUNDED") {
                        refundTradeAttemptsRef.current += 1;

                        if (refundTradeAttemptsRef.current < REFUND_TRADE_POLL_MAX) {
                            setRefundTradePending(true);
                            shouldPollRefundTrade = true;
                        } else {
                            setRefundTradePending(false);
                            setRefundTradeTimedOut(true);
                        }
                    }
                }
            }

            setLoading(false);

            if (shouldPollRefundTrade) {
                scheduleNext(() => {
                    void loadDetail();
                });
            }

            // PROCESSING이면 웹훅 반영을 기다리며 이전 조회가 끝난 뒤에만 다음 요청을 예약한다.
            if (
                kind === "success" &&
                result.detail.status === "PROCESSING" &&
                attempts < PAYMENT_POLL_MAX
            ) {
                scheduleNext(() => {
                    void loadDetail();
                });
            }
        }

        refundTradeAttemptsRef.current = 0;
        void loadDetail();

        return () => {
            cancelled = true;

            if (timer !== undefined) {
                window.clearTimeout(timer);
            }
        };
    }, [clearDisplayMember, kind, member, paymentUuid, refundReloadKey]);

    async function handleResumeCheckout() {
        if (!detail?.tradeUuid || acting) {
            return;
        }

        const storedKey = readPaymentIdempotencyKey(detail.tradeUuid);

        if (!storedKey) {
            setError("이전 결제 요청 키를 찾지 못했어요. 취소를 확정한 뒤 다시 결제해 주세요.");
            return;
        }

        setActing(true);
        setNotice("");
        setError("");

        try {
            let idempotencyKey = storedKey;
            let created = await createPayment({
                tradeUuid: detail.tradeUuid,
                methodCode: "CARD",
                termsCode: PAYMENT_TERMS_CODE,
                termsVersion: PAYMENT_TERMS_VERSION,
                termsAgreed: true,
                idempotencyKey,
            });

            // 409/4905만 신규 키 신호다. 저장된 키가 이번 실패 요청과 같을 때만 한 번 재요청한다.
            if (!created.ok && created.retryWithNewKey) {
                const nextKey = replacePaymentIdempotencyKeyIfCurrent(
                    detail.tradeUuid,
                    idempotencyKey,
                );

                if (nextKey) {
                    idempotencyKey = nextKey;
                    created = await createPayment({
                        tradeUuid: detail.tradeUuid,
                        methodCode: "CARD",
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

                setError(created.message);
                setActing(false);
                return;
            }

            savePaymentAttemptUuid(detail.tradeUuid, created.payment.paymentUuid);
            setNotice("결제 페이지로 이동해요.");
            window.location.assign(created.payment.checkoutUrl);
        } catch {
            setError("결제 페이지로 이동하지 못했어요. 다시 시도해 주세요.");
            setActing(false);
        }
    }

    async function handleConfirmCancel() {
        if (!detail || acting) {
            return;
        }

        setActing(true);
        setNotice("");
        setError("");

        const canceled = await cancelPayment(detail.paymentUuid);

        if (!canceled.ok) {
            if (
                canceled.message === AUTH_SESSION_EXPIRED_MESSAGE ||
                canceled.message.includes("로그인")
            ) {
                clearDisplayMember();
                setLoginOpen(true);
            }

            setError(canceled.message);
            setActing(false);
            return;
        }

        if (detail.tradeUuid) {
            clearPaymentIdempotencyKeyIfCurrent(detail.tradeUuid, detail.paymentUuid);
        }

        const refreshed = await getPaymentDetail(detail.paymentUuid);

        if (refreshed.ok) {
            rememberDetail(refreshed.detail);
        } else {
            rememberDetail({
                ...detail,
                status: canceled.status,
                statusLabel: "결제 취소",
                canceledAt: canceled.canceledAt,
            });
        }

        setNotice("결제를 취소했어요. 다시 결제하려면 새 요청으로 시작합니다.");
        setActing(false);
    }

    useEffect(() => {
        let cancelled = false;
        let attempts = 0;
        let timer: number | undefined;
        async function loadRefund() {
            if (
                kind !== "success" ||
                !member ||
                !detail ||
                (detail.status !== "SUCCEEDED" && detail.status !== "REFUNDED")
            ) {
                setRefund(null);
                refundStatusRef.current = "";
                setRefundLookup("pending");
                setRefundError("");
                return;
            }

            setRefundLookup("pending");
            const result = await getRefundDetail(detail.paymentUuid);

            if (cancelled) {
                return;
            }

            attempts += 1;

            if (!result.ok) {
                if (
                    result.message === AUTH_SESSION_EXPIRED_MESSAGE ||
                    result.message.includes("로그인")
                ) {
                    clearDisplayMember();
                    setLoginOpen(true);
                    setRefund(null);
                    setRefundLookup("error");
                    setRefundError(result.message);
                    return;
                }

                if (result.notFound) {
                    setRefund(null);
                    refundStatusRef.current = "";
                    setRefundLookup("not_found");
                    setRefundError("");
                    return;
                }

                if (isOpenRefundStatus(refundStatusRef.current) && attempts < PAYMENT_POLL_MAX) {
                    timer = window.setTimeout(() => {
                        void loadRefund();
                    }, PAYMENT_POLL_INTERVAL_MS);
                    return;
                }

                setRefundLookup("error");
                setRefundError(result.message);
                return;
            }

            refundStatusRef.current = result.detail.refundStatus;
            setRefund(result.detail);
            setRefundLookup("found");
            setRefundError("");

            if (result.detail.refundStatus === "FAILED") {
                replaceRefundIdempotencyKeyIfFailed(
                    detail.paymentUuid,
                    result.detail.refundStatus,
                    result.detail.refundUuid,
                );
            }

            if (result.detail.refundStatus === "SUCCEEDED") {
                clearRefundIdempotencyKey(detail.paymentUuid);

                if (paymentRefreshRefundUuidRef.current !== result.detail.refundUuid) {
                    paymentRefreshRefundUuidRef.current = result.detail.refundUuid;
                    // detail 갱신이 이 Effect를 다시 시작해도 거래 동기화 재조회는 먼저 예약한다.
                    setRefundReloadKey((key) => key + 1);

                    if (detailRef.current) {
                        rememberDetail(applyRefundedPaymentDetail(detailRef.current));
                    }

                    const payment = await getPaymentDetail(detail.paymentUuid);

                    if (cancelled) {
                        return;
                    }

                    if (!payment.ok) {
                        if (
                            payment.message === AUTH_SESSION_EXPIRED_MESSAGE ||
                            payment.message.includes("로그인")
                        ) {
                            clearDisplayMember();
                            setLoginOpen(true);
                            setRefundError(payment.message);
                            return;
                        }
                    } else {
                        rememberDetail(
                            applyRefundedPaymentDetail(
                                keepRefundedPaymentDetail(detailRef.current, payment.detail),
                            ),
                        );
                    }
                }
            }

            if (isOpenRefundStatus(result.detail.refundStatus) && attempts < PAYMENT_POLL_MAX) {
                timer = window.setTimeout(() => {
                    void loadRefund();
                }, PAYMENT_POLL_INTERVAL_MS);
            }
        }

        void loadRefund();

        return () => {
            cancelled = true;

            if (timer !== undefined) {
                window.clearTimeout(timer);
            }
        };
    }, [clearDisplayMember, detail, kind, member, refundReloadKey]);

    async function handleRefund(reason: string) {
        if (!detail || acting) {
            return;
        }

        const refundEnabled = isPaymentRefundRequestEnabled();
        const canSubmitNew = canRequestPaymentRefund({
            tab: "buy",
            paymentUuid: detail.paymentUuid,
            paymentStatusCode: detail.status,
            tradePaymentStatus,
            refundLookup,
            refundStatus: refund?.refundStatus,
        });
        const canSubmitReady = canRetryReadyRefund({
            paymentUuid: detail.paymentUuid,
            refundLookup,
            refundStatus: refund?.refundStatus,
        });

        if (!refundEnabled || (!canSubmitNew && !canSubmitReady)) {
            setRefundError("환불 요청을 진행할 수 없어요. 환불 상태를 다시 확인해 주세요.");
            setRefundOpen(false);
            return;
        }

        setActing(true);
        setRefundError("");
        setError("");
        setNotice("");

        const requestReason = resolveRefundRequestReason({
            paymentUuid: detail.paymentUuid,
            refundStatus: refund?.refundStatus,
            submittedReason: reason,
        });
        const attempt = markRefundAttemptSubmitted(detail.paymentUuid, requestReason);
        const idempotencyKey = ensureRefundIdempotencyKey(
            detail.paymentUuid,
            attempt.reason ?? requestReason,
        );
        const result = await refundPayment({
            paymentUuid: detail.paymentUuid,
            reason: attempt.reason ?? requestReason,
            idempotencyKey,
        });

        if (!result.ok) {
            if (
                result.message === AUTH_SESSION_EXPIRED_MESSAGE ||
                result.message.includes("로그인")
            ) {
                clearDisplayMember();
                setLoginOpen(true);
            }

            setRefundError(result.message);
            setActing(false);
            return;
        }

        if (result.refund.refundStatus === "FAILED") {
            replaceRefundIdempotencyKeyIfFailed(
                detail.paymentUuid,
                result.refund.refundStatus,
                result.refund.refundUuid,
            );
            setRefundError("환불이 실패했어요. 사유를 확인한 뒤 다시 요청할 수 있어요.");
            setRefundReloadKey((key) => key + 1);
            setActing(false);
            return;
        }

        if (result.refund.refundStatus === "SUCCEEDED") {
            clearRefundIdempotencyKey(detail.paymentUuid);

            if (detailRef.current) {
                rememberDetail(applyRefundedPaymentDetail(detailRef.current));
            }

            const payment = await getPaymentDetail(detail.paymentUuid);

            if (!payment.ok) {
                if (
                    payment.message === AUTH_SESSION_EXPIRED_MESSAGE ||
                    payment.message.includes("로그인")
                ) {
                    clearDisplayMember();
                    setLoginOpen(true);
                    setRefundError(payment.message);
                    setActing(false);
                    return;
                }
            } else {
                paymentRefreshRefundUuidRef.current = result.refund.refundUuid;
                rememberDetail(
                    applyRefundedPaymentDetail(
                        keepRefundedPaymentDetail(detailRef.current, payment.detail),
                    ),
                );
            }
        }

        setRefundOpen(false);
        setNotice(
            result.refund.refundStatus === "PROCESSING"
                ? "환불 요청을 접수했어요. 처리가 끝나면 상태가 바뀝니다."
                : "환불을 요청했어요.",
        );
        setRefundReloadKey((key) => key + 1);
        setActing(false);
    }

    const sessionOpen = Boolean(detail && isOpenPaymentStatus(detail.status));
    // Success PROCESSING은 웹훅 대기일 수 있어 이어하기 버튼을 두지 않는다.
    const canResumeCheckout = kind !== "success" && sessionOpen;
    const canStartNewPayment = Boolean(
        detail?.tradeUuid &&
        (detail.status === "FAILED" ||
            detail.status === "CANCELED" ||
            detail.status === "CANCELLED"),
    );
    const refundRequestEnabled = isPaymentRefundRequestEnabled();
    const refundEligible = Boolean(
        kind === "success" &&
        detail &&
        canRequestPaymentRefund({
            tab: "buy",
            paymentUuid: detail.paymentUuid,
            paymentStatusCode: detail.status,
            tradePaymentStatus,
            refundLookup,
            refundStatus: refund?.refundStatus,
        }),
    );
    const readyRetryEligible = Boolean(
        kind === "success" &&
        detail &&
        canRetryReadyRefund({
            paymentUuid: detail.paymentUuid,
            refundLookup,
            refundStatus: refund?.refundStatus,
        }),
    );
    const showRefund = refundRequestEnabled && refundEligible;
    const showReadyRetry = refundRequestEnabled && readyRetryEligible;
    const showRefundHold = !refundRequestEnabled && (refundEligible || readyRetryEligible);
    const refundInitialReason =
        refund?.refundStatus === "READY" || refund?.refundStatus === "FAILED"
            ? (detail ? readRefundAttempt(detail.paymentUuid)?.reason : undefined) || refund.reason
            : ((detail ? readRefundAttempt(detail.paymentUuid)?.reason : undefined) ?? "");
    const refundReasonLocked = Boolean(
        detail &&
        (readyRetryEligible || isRefundReasonLocked(detail.paymentUuid, refund?.refundStatus)),
    );

    return (
        <>
            <PaymentCheckoutTemplate
                backHref="/orders?tab=buy"
                backLabel="구매 내역으로"
                description={description}
            >
                <section className="clay-panel rounded-clay p-5 sm:p-6">
                    <Text variant="eyebrow">PAYMENT</Text>
                    <h1 className="mt-2 text-xl font-semibold text-[#29264B]">{title}</h1>

                    {loading ? (
                        <p className="mt-4 text-sm text-clay-muted">
                            결제 상태를 불러오는 중이에요.
                        </p>
                    ) : null}

                    {notice ? (
                        <p className="mt-4 rounded-2xl bg-clay-butter/80 px-4 py-3 text-sm text-clay-navy">
                            {notice}
                        </p>
                    ) : null}

                    {!loading && error ? (
                        <p className="mt-4 text-sm text-[#8454E8]">{error}</p>
                    ) : null}

                    {!loading && refundError ? (
                        <p className="mt-4 text-sm text-[#8454E8]">{refundError}</p>
                    ) : null}

                    {!loading && detail ? (
                        <dl className="mt-6 grid gap-3 text-sm text-[#29264B]">
                            <div className="flex justify-between gap-4">
                                <dt className="text-clay-muted">상태</dt>
                                <dd className="font-medium">{detail.statusLabel}</dd>
                            </div>
                            <div className="flex justify-between gap-4">
                                <dt className="text-clay-muted">금액</dt>
                                <dd className="font-medium">
                                    {formatUsd(detail.amount)} {detail.currencyCode}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-4">
                                <dt className="text-clay-muted">수단</dt>
                                <dd>{detail.methodLabel}</dd>
                            </div>
                            {detail.productName ? (
                                <div className="flex justify-between gap-4">
                                    <dt className="text-clay-muted">상품</dt>
                                    <dd className="text-right">{detail.productName}</dd>
                                </div>
                            ) : null}
                            {detail.approvedAt ? (
                                <div className="flex justify-between gap-4">
                                    <dt className="text-clay-muted">승인 시각</dt>
                                    <dd>{detail.approvedAt}</dd>
                                </div>
                            ) : null}
                            {kind === "success" && tradePaymentStatus === "REFUNDED" ? (
                                <div className="flex justify-between gap-4">
                                    <dt className="text-clay-muted">거래 결제 상태</dt>
                                    <dd>환불 완료</dd>
                                </div>
                            ) : null}
                            {refund ? (
                                <>
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-clay-muted">환불 상태</dt>
                                        <dd>{refund.refundStatusLabel}</dd>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-clay-muted">환불 금액</dt>
                                        <dd>
                                            {formatUsd(refund.refundAmount)} {refund.currencyCode}
                                        </dd>
                                    </div>
                                    {refund.reason ? (
                                        <div className="flex justify-between gap-4">
                                            <dt className="text-clay-muted">환불 사유</dt>
                                            <dd className="text-right">{refund.reason}</dd>
                                        </div>
                                    ) : null}
                                    {refund.requestedAt ? (
                                        <div className="flex justify-between gap-4">
                                            <dt className="text-clay-muted">환불 요청 시각</dt>
                                            <dd>{refund.requestedAt}</dd>
                                        </div>
                                    ) : null}
                                    {refund.refundedAt ? (
                                        <div className="flex justify-between gap-4">
                                            <dt className="text-clay-muted">환불 완료 시각</dt>
                                            <dd>{refund.refundedAt}</dd>
                                        </div>
                                    ) : null}
                                </>
                            ) : null}
                            {kind === "success" && detail.status === "PROCESSING" ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    결제가 처리 중이에요. 잠시 후 주문 상세에서도 확인할 수 있어요.
                                </p>
                            ) : null}
                            {showRefund ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    결제 완료 건은 전액 환불을 요청할 수 있어요. 환불 뒤에는 구매
                                    확정과 운송장 등록이 막힙니다.
                                </p>
                            ) : null}
                            {kind === "success" &&
                            (detail.status === "REFUNDED" || tradePaymentStatus === "REFUNDED") ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    환불이 완료됐어요. 주문 상세에서 거래 결제 상태를 확인할 수
                                    있어요.
                                </p>
                            ) : null}
                            {kind === "success" && refundTradePending ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    결제는 환불됐어요. 거래 결제 상태가 환불 완료로 바뀌는지
                                    확인하고 있어요.
                                </p>
                            ) : null}
                            {kind === "success" &&
                            refundTradeTimedOut &&
                            detail.status === "REFUNDED" &&
                            tradePaymentStatus !== "REFUNDED" ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    결제는 환불됐지만 거래 결제 상태가 아직 반영되지 않았어요. 주문
                                    상세에서 다시 확인해 주세요.
                                </p>
                            ) : null}
                            {showReadyRetry ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    이전 환불 요청이 준비 상태로 남아 있어요. 같은 키와 사유로 다시
                                    시도할 수 있어요.
                                </p>
                            ) : null}
                            {showRefundHold ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    구매·배송 상태 검증이 맞춰지기 전까지 환불 요청은 운영에서 막아
                                    두었어요.
                                </p>
                            ) : null}
                            {kind === "success" &&
                            (detail.status === "SUCCEEDED" || detail.status === "REFUNDED") &&
                            refundLookup === "pending" ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    환불 상태를 확인하는 중이에요.
                                </p>
                            ) : null}
                            {refund && isOpenRefundStatus(refund.refundStatus) ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    환불이 진행 중이에요. 완료되면 결제 상태가 환불 완료로 바뀝니다.
                                </p>
                            ) : null}
                            {kind === "cancel" && sessionOpen ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    이어서 결제하거나 취소를 확정한 뒤에 새 결제를 시작해 주세요.
                                </p>
                            ) : null}
                        </dl>
                    ) : null}

                    <div className="mt-8 flex flex-wrap gap-3">
                        {canResumeCheckout ? (
                            <Button
                                disabled={acting}
                                onClick={() => {
                                    void handleResumeCheckout();
                                }}
                            >
                                {acting ? "처리 중" : "결제 이어하기"}
                            </Button>
                        ) : null}
                        {kind === "cancel" && sessionOpen ? (
                            <Button
                                variant="secondary"
                                disabled={acting}
                                onClick={() => {
                                    void handleConfirmCancel();
                                }}
                            >
                                결제 취소 확정
                            </Button>
                        ) : null}
                        {canStartNewPayment && detail?.tradeUuid ? (
                            <Button
                                onClick={() => {
                                    router.push(
                                        `/payments/checkout/${encodeURIComponent(detail.tradeUuid)}`,
                                    );
                                }}
                            >
                                다시 결제하기
                            </Button>
                        ) : null}
                        {showRefund || showReadyRetry ? (
                            <Button
                                disabled={acting}
                                onClick={() => {
                                    setRefundError("");
                                    setNotice("");
                                    setRefundOpen(true);
                                }}
                            >
                                {showReadyRetry ? "환불 다시 시도" : "결제 환불"}
                            </Button>
                        ) : null}
                        {showRefundHold ? <Button disabled>결제 환불</Button> : null}
                        <Button variant="secondary" onClick={() => router.push("/orders?tab=buy")}>
                            구매 내역
                        </Button>
                        <Link
                            href="/chat"
                            className="inline-flex items-center text-sm font-medium text-[#8454E8]"
                        >
                            채팅으로
                        </Link>
                    </div>
                </section>
            </PaymentCheckoutTemplate>

            {refundOpen && detail && (showRefund || showReadyRetry) ? (
                <OrderRefundDialog
                    productTitle={detail.productName || "이 결제"}
                    initialReason={refundInitialReason}
                    reasonLocked={refundReasonLocked}
                    submitting={acting}
                    submitDisabled={!showRefund && !showReadyRetry}
                    errorMessage={refundError}
                    onCancel={() => {
                        if (!acting) {
                            setRefundOpen(false);
                        }
                    }}
                    onConfirm={(reason) => {
                        void handleRefund(reason);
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
                        const nextPath = paymentUuid
                            ? kind === "success"
                                ? `/payments/success?paymentUuid=${encodeURIComponent(paymentUuid)}`
                                : `/payments/cancel?paymentUuid=${encodeURIComponent(paymentUuid)}`
                            : kind === "success"
                              ? "/payments/success"
                              : "/payments/cancel";
                        router.push(`/login?next=${encodeURIComponent(nextPath)}`);
                    }}
                />
            ) : null}
        </>
    );
}
