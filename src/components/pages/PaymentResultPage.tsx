"use client";

import Link from "@/components/atoms/AppLink";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { Text } from "@/components/atoms/Text";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import { OrderRefundDialog } from "@/components/organisms/OrderRefundDialog";
import { PaymentCheckoutTemplate } from "@/components/templates/PaymentCheckoutTemplate";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { getTradeOrderById } from "@/features/order/api/GetOrderList";
import {
    ORDER_TAB,
    getOrderDetailHref,
    getTradePhaseLabel,
    isPaidTradePhase,
} from "@/features/order/model/Order";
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
const TRADE_POLL_MAX = 8;
const PAYMENT_POLL_INTERVAL_MS = 2500;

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
    const [tradePhase, setTradePhase] = useState<string | undefined>();
    const [tradeSyncPending, setTradeSyncPending] = useState(false);
    const [tradeSyncTimedOut, setTradeSyncTimedOut] = useState(false);
    const refundStatusRef = useRef("");
    const paymentRefreshRefundUuidRef = useRef("");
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
        let paymentAttempts = 0;
        let tradeAttempts = 0;
        let timer: number | undefined;

        function scheduleNext(run: () => void) {
            timer = window.setTimeout(run, PAYMENT_POLL_INTERVAL_MS);
        }

        async function syncTradePhase(tradeUuid: string): Promise<boolean> {
            try {
                const order = await getTradeOrderById(tradeUuid, ORDER_TAB.BUY);

                if (cancelled) {
                    return true;
                }

                if (!order) {
                    throw new Error("거래 상태를 확인하지 못했어요.");
                }

                const nextPhase = order.phase;
                setTradePhase(nextPhase);

                if (isPaidTradePhase(nextPhase) || nextPhase === "CANCELED") {
                    setTradeSyncPending(false);
                    setTradeSyncTimedOut(false);
                    return true;
                }

                // 결제 승인 동기화는 아직 결제 대기인 거래만 기다린다.
                if (nextPhase !== "AWAITING_PAYMENT") {
                    setTradeSyncPending(false);
                    setTradeSyncTimedOut(false);
                    return true;
                }

                tradeAttempts += 1;

                if (tradeAttempts < TRADE_POLL_MAX) {
                    setTradeSyncPending(true);
                    setTradeSyncTimedOut(false);
                    return false;
                }

                setTradeSyncPending(false);
                setTradeSyncTimedOut(true);
                return true;
            } catch (error) {
                if (cancelled) {
                    return true;
                }

                const message =
                    error instanceof Error ? error.message : "거래 상태를 확인하지 못했어요.";

                if (message === AUTH_SESSION_EXPIRED_MESSAGE || message.includes("로그인")) {
                    clearDisplayMember();
                    setLoginOpen(true);
                    setError(message);
                    setTradeSyncPending(false);
                    return true;
                }

                tradeAttempts += 1;

                if (tradeAttempts < TRADE_POLL_MAX) {
                    setTradeSyncPending(true);
                    return false;
                }

                setTradeSyncPending(false);
                setTradeSyncTimedOut(true);
                return true;
            }
        }

        async function keepApprovedPaymentAfterLookupFailure(message: string): Promise<boolean> {
            const confirmed = detailRef.current;

            if (kind !== "success" || confirmed?.status !== "SUCCEEDED") {
                return false;
            }

            rememberDetail(confirmed);
            setLoading(false);

            if (confirmed.tradeUuid) {
                const tradeSettled = await syncTradePhase(confirmed.tradeUuid);

                if (cancelled) {
                    return true;
                }

                if (!tradeSettled) {
                    setError(message);
                    scheduleNext(() => {
                        void loadDetail();
                    });
                    return true;
                }
            }

            // 승인은 유지하고, 결제 원장 재조회 실패만 별도로 알린다.
            setError(message);
            return true;
        }

        async function loadDetail() {
            if (!member) {
                rememberDetail(null);
                setNotice("");
                setTradePhase(undefined);
                setTradeSyncPending(false);
                setTradeSyncTimedOut(false);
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
                setTradePhase(undefined);
                setTradeSyncPending(false);
                setTradeSyncTimedOut(false);
                setLoading(false);
                setError("paymentUuid가 없어 결제 상태를 확인할 수 없어요.");
                return;
            }

            if (paymentAttempts === 0 && tradeAttempts === 0) {
                // 이미 확인한 승인 정보는 재조회 시작 때 비우지 않는다.
                if (detailRef.current?.status !== "SUCCEEDED") {
                    rememberDetail(null);
                    setTradePhase(undefined);
                    setTradeSyncPending(false);
                    setTradeSyncTimedOut(false);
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

            paymentAttempts += 1;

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

                if (await keepApprovedPaymentAfterLookupFailure(result.message)) {
                    return;
                }

                // 조회 실패도 횟수에 포함한다. 한도를 넘기면 폴링을 멈춘다.
                if (kind === "success" && paymentAttempts < PAYMENT_POLL_MAX) {
                    setError(result.message);
                    setLoading(false);
                    scheduleNext(() => {
                        void loadDetail();
                    });
                    return;
                }

                rememberDetail(null);
                setError(result.message);
                setLoading(false);
                return;
            }

            const alreadyApproved = detailRef.current?.status === "SUCCEEDED";
            rememberDetail(result.detail);
            setError("");

            if (kind === "success" && result.detail.status === "SUCCEEDED" && !alreadyApproved) {
                // PROCESSING 단계 재시도는 승인 이후 조회 한도에 넣지 않는다.
                paymentAttempts = 0;
            }

            if (isTerminalPaymentStatus(result.detail.status) && result.detail.tradeUuid) {
                clearPaymentIdempotencyKeyIfCurrent(
                    result.detail.tradeUuid,
                    result.detail.paymentUuid,
                );
            }

            setLoading(false);

            if (kind === "cancel" && result.detail.tradeUuid) {
                try {
                    const order = await getTradeOrderById(result.detail.tradeUuid, ORDER_TAB.BUY);

                    if (!cancelled) {
                        setTradePhase(order?.phase);
                    }
                } catch {
                    if (!cancelled) {
                        setTradePhase(undefined);
                    }
                }
            }

            // PROCESSING이면 웹훅 반영을 기다리며 이전 조회가 끝난 뒤에만 다음 요청을 예약한다.
            if (
                kind === "success" &&
                result.detail.status === "PROCESSING" &&
                paymentAttempts < PAYMENT_POLL_MAX
            ) {
                scheduleNext(() => {
                    void loadDetail();
                });
                return;
            }

            if (kind === "success" && result.detail.tradeUuid) {
                if (result.detail.status === "SUCCEEDED") {
                    const tradeSettled = await syncTradePhase(result.detail.tradeUuid);

                    if (!cancelled && !tradeSettled) {
                        scheduleNext(() => {
                            void loadDetail();
                        });
                    }
                } else if (result.detail.status === "REFUNDED") {
                    setTradeSyncPending(false);
                    setTradeSyncTimedOut(false);

                    try {
                        const order = await getTradeOrderById(
                            result.detail.tradeUuid,
                            ORDER_TAB.BUY,
                        );

                        if (!cancelled) {
                            setTradePhase(order?.phase);
                        }
                    } catch {
                        if (!cancelled) {
                            setTradePhase(undefined);
                        }
                    }
                }
            }
        }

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

            const refreshed = await getPaymentDetail(detail.paymentUuid);

            if (refreshed.ok) {
                rememberDetail(refreshed.detail);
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
                    const payment = await getPaymentDetail(detail.paymentUuid);

                    if (!cancelled && payment.ok) {
                        paymentRefreshRefundUuidRef.current = result.detail.refundUuid;
                        rememberDetail(payment.detail);

                        if (payment.detail.status === "REFUNDED") {
                            setTradeSyncPending(false);
                            setTradeSyncTimedOut(false);
                        }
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
            const payment = await getPaymentDetail(detail.paymentUuid);

            if (payment.ok) {
                paymentRefreshRefundUuidRef.current = result.refund.refundUuid;
                rememberDetail(payment.detail);

                if (payment.detail.status === "REFUNDED") {
                    setTradeSyncPending(false);
                    setTradeSyncTimedOut(false);
                }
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
                    <h1 className="mt-2 text-xl font-semibold text-[#1c1917]">{title}</h1>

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
                        <p className="mt-4 text-sm text-[#8c4a32]">{error}</p>
                    ) : null}

                    {!loading && refundError ? (
                        <p className="mt-4 text-sm text-[#8c4a32]">{refundError}</p>
                    ) : null}

                    {!loading && detail ? (
                        <dl className="mt-6 grid gap-3 text-sm text-[#1c1917]">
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
                            {tradePhase ? (
                                <div className="flex justify-between gap-4">
                                    <dt className="text-clay-muted">거래 상태</dt>
                                    <dd>{getTradePhaseLabel(tradePhase)}</dd>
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
                            {kind === "success" && detail.status === "REFUNDED" ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    환불이 완료됐어요. 아래 환불 상태를 확인해 주세요.
                                </p>
                            ) : null}
                            {kind === "success" &&
                            detail.status === "SUCCEEDED" &&
                            tradePhase === "AWAITING_PAYMENT" &&
                            tradeSyncPending ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    결제는 승인됐어요. 거래 상태가 결제 완료로 바뀌는지 확인하고
                                    있어요.
                                </p>
                            ) : null}
                            {kind === "success" &&
                            detail.status === "SUCCEEDED" &&
                            isPaidTradePhase(tradePhase) ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    결제가 승인됐고 거래도 결제 완료로 반영됐어요.
                                </p>
                            ) : null}
                            {kind === "success" &&
                            detail.status === "SUCCEEDED" &&
                            tradeSyncTimedOut &&
                            (tradePhase === "AWAITING_PAYMENT" || !tradePhase) ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    결제는 승인됐어요. 거래 상태를 확인하지 못했거나 아직 결제
                                    대기예요. 주문 상세에서 다시 확인해 주세요.
                                </p>
                            ) : null}
                            {showRefund ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    결제 완료 건은 전액 환불을 요청할 수 있어요. 구매 서비스의 거래
                                    상태 검증은 후속입니다.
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
                        {detail?.tradeUuid ? (
                            <Button
                                variant="secondary"
                                onClick={() => {
                                    router.push(
                                        getOrderDetailHref(detail.tradeUuid, {
                                            tab: ORDER_TAB.BUY,
                                            paymentUuid: detail.paymentUuid,
                                        }),
                                    );
                                }}
                            >
                                주문 상세
                            </Button>
                        ) : null}
                        <Button variant="secondary" onClick={() => router.push("/orders?tab=buy")}>
                            구매 내역
                        </Button>
                        <Link
                            href="/chat"
                            className="inline-flex items-center text-sm font-medium text-[#8c4a32]"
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
