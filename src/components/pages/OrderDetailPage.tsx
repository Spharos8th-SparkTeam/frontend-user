"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { OrderCancelDialog } from "@/components/organisms/OrderCancelDialog";
import { OrderPaymentSection } from "@/components/organisms/OrderPaymentSection";
import { OrderProductSection } from "@/components/organisms/OrderProductSection";
import { OrderRefundDialog } from "@/components/organisms/OrderRefundDialog";
import { OrderReviewForm } from "@/components/organisms/OrderReviewForm";
import { ShipmentRegisterDialog } from "@/components/organisms/ShipmentRegisterDialog";
import { TrackingDialog } from "@/components/organisms/TrackingDialog";
import { OrderDetailTemplate } from "@/components/templates/OrderDetailTemplate";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { getOrderById } from "@/features/order/api/GetOrderList";
import {
    cancelOrderTrade,
    confirmOrderTrade,
    getOrderShipment,
    registerOrderShipment,
} from "@/features/order/api/TradeActionApi";
import type { ShipmentDetail } from "@/features/order/api/TradeApi";
import {
    ORDER_FILTER,
    ORDER_TAB,
    canCancelTrade,
    canConfirmPurchase,
    canRegisterShipment,
    canWriteReview,
    isRefundedTradePayment,
    applyRefundedPaymentStatus,
    keepConfirmedRefundedPayment,
    type Order,
    type OrderFilter,
    type OrderTab,
} from "@/features/order/model/Order";
import { getRefundDetail, refundPayment } from "@/features/payment/api/PaymentApi";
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

type OrderDetailPageProps = {
    orderId: string;
    tab: OrderTab;
    listFilter?: OrderFilter;
};

const REFUND_POLL_MAX = 8;
const REFUND_POLL_INTERVAL_MS = 2500;
const REFUND_TRADE_POLL_MAX = 8;
const REFUND_TRADE_POLL_INTERVAL_MS = 2500;

function isLoginExpiredMessage(message: string): boolean {
    return message === AUTH_SESSION_EXPIRED_MESSAGE || message.includes("로그인");
}

export function OrderDetailPage({
    orderId,
    tab,
    listFilter = ORDER_FILTER.ALL,
}: OrderDetailPageProps) {
    const router = useRouter();
    const { member, clearDisplayMember } = useMemberSession();
    const [order, setOrder] = useState<Order | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [cancelOpen, setCancelOpen] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [refundOpen, setRefundOpen] = useState(false);
    const [trackOpen, setTrackOpen] = useState(false);
    const [shipOpen, setShipOpen] = useState(false);
    const [message, setMessage] = useState("");
    const [actionError, setActionError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const [refund, setRefund] = useState<RefundDetail | null>(null);
    const [refundError, setRefundError] = useState("");
    const [refundLookup, setRefundLookup] = useState<RefundLookupState>("pending");
    const refundStatusRef = useRef("");
    const paymentRefreshRefundUuidRef = useRef("");
    const refundTradeAttemptsRef = useRef(0);
    const orderRef = useRef<Order | null>(null);
    const [refundTradePending, setRefundTradePending] = useState(false);
    const [refundTradeTimedOut, setRefundTradeTimedOut] = useState(false);

    function rememberOrder(next: Order | null) {
        orderRef.current = next;
        setOrder(next);
    }

    const expireSession = useCallback(
        (detail: string) => {
            clearDisplayMember();
            setLoadError(detail);
            router.replace(`/login?next=${encodeURIComponent(`/orders/${orderId}?tab=${tab}`)}`);
        },
        [clearDisplayMember, orderId, router, tab],
    );

    useEffect(() => {
        let cancelled = false;
        let timer: number | undefined;

        function scheduleSilentReload() {
            timer = window.setTimeout(() => {
                void loadDetail(true);
            }, REFUND_TRADE_POLL_INTERVAL_MS);
        }

        function applyRefundTradeSync(
            detail: Order,
            previous: Order | null,
            silent = false,
        ): boolean {
            const waitingRefundTrade =
                detail.paymentStatusCode === "REFUNDED" && detail.tradePaymentStatus !== "REFUNDED";
            const incompleteSilentWait =
                silent &&
                refundTradeAttemptsRef.current > 0 &&
                detail.tradePaymentStatus !== "REFUNDED" &&
                (detail.paymentStatusCode === "REFUNDED" ||
                    previous?.paymentStatusCode === "REFUNDED");

            if (!waitingRefundTrade && !incompleteSilentWait) {
                refundTradeAttemptsRef.current = 0;
                setRefundTradePending(false);
                setRefundTradeTimedOut(false);
                return false;
            }

            refundTradeAttemptsRef.current += 1;

            if (refundTradeAttemptsRef.current < REFUND_TRADE_POLL_MAX) {
                setRefundTradePending(true);
                setRefundTradeTimedOut(false);
                return true;
            }

            setRefundTradePending(false);
            setRefundTradeTimedOut(true);
            return false;
        }

        function applyRefundTradeSyncFailure(): boolean {
            refundTradeAttemptsRef.current += 1;

            if (refundTradeAttemptsRef.current < REFUND_TRADE_POLL_MAX) {
                setRefundTradePending(true);
                setRefundTradeTimedOut(false);
                return true;
            }

            setRefundTradePending(false);
            setRefundTradeTimedOut(true);
            return false;
        }

        async function loadDetail(silent = false) {
            let shouldPoll = false;

            if (!member) {
                rememberOrder(null);
                setRefund(null);
                setRefundTradePending(false);
                setRefundTradeTimedOut(false);
                setLoadError("로그인이 필요합니다.");
                setLoading(false);
                return;
            }

            if (!silent) {
                refundTradeAttemptsRef.current = 0;
                setLoading(true);
            }

            setLoadError("");

            try {
                const detail = await getOrderById(orderId, tab);

                if (cancelled) {
                    return;
                }

                if (!detail) {
                    if (silent) {
                        shouldPoll = applyRefundTradeSyncFailure();
                        return;
                    }

                    rememberOrder(null);
                    setRefund(null);
                    setRefundTradePending(false);
                    setRefundTradeTimedOut(false);
                    setLoadError("거래를 찾을 수 없어요.");
                    return;
                }

                const previous = orderRef.current;
                const merged = keepConfirmedRefundedPayment(previous, detail);
                rememberOrder(merged);
                shouldPoll = applyRefundTradeSync(merged, previous, silent);

                const shipmentResult = await getOrderShipment(orderId);

                if (cancelled) {
                    return;
                }

                if (!shipmentResult.ok) {
                    if (shipmentResult.expired || isLoginExpiredMessage(shipmentResult.message)) {
                        shouldPoll = false;
                        expireSession(shipmentResult.message);
                    }

                    return;
                }

                if (shipmentResult.shipment) {
                    rememberOrder({
                        ...merged,
                        trackingNumber: shipmentResult.shipment.trackingNumber,
                    });
                }
            } catch (error) {
                if (cancelled) {
                    return;
                }

                const detail =
                    error instanceof Error ? error.message : "거래 상세를 불러오지 못했습니다.";

                if (isLoginExpiredMessage(detail)) {
                    shouldPoll = false;
                    expireSession(detail);
                    return;
                }

                if (silent) {
                    shouldPoll = applyRefundTradeSyncFailure();
                    return;
                }

                rememberOrder(null);
                setRefund(null);
                setRefundTradePending(false);
                setRefundTradeTimedOut(false);
                setLoadError(detail);
            } finally {
                if (!cancelled) {
                    setLoading(false);

                    if (shouldPoll) {
                        scheduleSilentReload();
                    }
                }
            }
        }

        void loadDetail(false);

        return () => {
            cancelled = true;

            if (timer !== undefined) {
                window.clearTimeout(timer);
            }
        };
    }, [orderId, tab, member, expireSession, reloadKey]);

    useEffect(() => {
        let cancelled = false;
        let attempts = 0;
        let timer: number | undefined;

        async function loadRefund() {
            if (
                !member ||
                !order ||
                order.tab !== ORDER_TAB.BUY ||
                !order.paymentUuid ||
                (order.paymentStatusCode !== "SUCCEEDED" && order.paymentStatusCode !== "REFUNDED")
            ) {
                setRefund(null);
                refundStatusRef.current = "";
                setRefundLookup("pending");
                setRefundError("");
                return;
            }

            setRefundLookup("pending");
            const result = await getRefundDetail(order.paymentUuid);

            if (cancelled) {
                return;
            }

            attempts += 1;

            if (!result.ok) {
                if (isLoginExpiredMessage(result.message)) {
                    expireSession(result.message);
                    return;
                }

                if (result.notFound) {
                    setRefund(null);
                    refundStatusRef.current = "";
                    setRefundLookup("not_found");
                    setRefundError("");
                    return;
                }

                if (isOpenRefundStatus(refundStatusRef.current) && attempts < REFUND_POLL_MAX) {
                    timer = window.setTimeout(() => {
                        void loadRefund();
                    }, REFUND_POLL_INTERVAL_MS);
                    return;
                }

                setRefundLookup("error");
                setRefundError(result.message);
                return;
            }

            setRefund(result.detail);
            refundStatusRef.current = result.detail.refundStatus;
            setRefundLookup("found");
            setRefundError("");

            if (result.detail.refundStatus === "FAILED") {
                replaceRefundIdempotencyKeyIfFailed(
                    order.paymentUuid,
                    result.detail.refundStatus,
                    result.detail.refundUuid,
                );
            }

            if (result.detail.refundStatus === "SUCCEEDED") {
                clearRefundIdempotencyKey(order.paymentUuid);

                if (paymentRefreshRefundUuidRef.current !== result.detail.refundUuid) {
                    paymentRefreshRefundUuidRef.current = result.detail.refundUuid;
                    // order 갱신이 이 Effect를 다시 시작해도 거래 동기화 재조회는 먼저 예약한다.
                    setReloadKey((key) => key + 1);

                    if (orderRef.current) {
                        rememberOrder(applyRefundedPaymentStatus(orderRef.current));
                    }

                    try {
                        const nextOrder = await getOrderById(order.id, order.tab);

                        if (!cancelled && nextOrder) {
                            rememberOrder(
                                applyRefundedPaymentStatus(
                                    keepConfirmedRefundedPayment(orderRef.current, nextOrder),
                                ),
                            );
                        }
                    } catch (error) {
                        const detail =
                            error instanceof Error
                                ? error.message
                                : "거래 상세를 불러오지 못했습니다.";

                        if (isLoginExpiredMessage(detail)) {
                            expireSession(detail);
                            return;
                        }
                    }
                }
            }

            if (isOpenRefundStatus(result.detail.refundStatus) && attempts < REFUND_POLL_MAX) {
                timer = window.setTimeout(() => {
                    void loadRefund();
                }, REFUND_POLL_INTERVAL_MS);
            }
        }

        void loadRefund();

        return () => {
            cancelled = true;

            if (timer !== undefined) {
                window.clearTimeout(timer);
            }
        };
    }, [member, order, expireSession, reloadKey]);

    const handleExpired = useCallback(
        (detail: string) => {
            setCancelOpen(false);
            setConfirmOpen(false);
            setRefundOpen(false);
            setTrackOpen(false);
            setShipOpen(false);
            expireSession(detail);
        },
        [expireSession],
    );

    async function confirmTradeAction() {
        if (!order || submitting) {
            return;
        }

        setSubmitting(true);
        setActionError("");

        const result = await confirmOrderTrade(order.id);

        setSubmitting(false);

        if (!result.ok) {
            if (result.expired) {
                handleExpired(result.message);
                return;
            }

            setActionError(result.message);
            return;
        }

        setConfirmOpen(false);
        setMessage(result.result.message);
        setReloadKey((key) => key + 1);
    }

    async function cancelTradeAction(input: { cancelReasonCode: string; cancelDetail?: string }) {
        if (!order || submitting) {
            return;
        }

        setSubmitting(true);
        setActionError("");

        const result = await cancelOrderTrade({
            tradeId: order.id,
            cancelReasonCode: input.cancelReasonCode,
            cancelDetail: input.cancelDetail,
        });

        setSubmitting(false);

        if (!result.ok) {
            if (result.expired) {
                handleExpired(result.message);
                return;
            }

            setActionError(result.message);
            return;
        }

        setCancelOpen(false);
        setMessage(result.result.message);
        setReloadKey((key) => key + 1);
    }

    async function refundTradeAction(reason: string) {
        if (!order?.paymentUuid || submitting) {
            return;
        }

        const refundEnabled = isPaymentRefundRequestEnabled();
        const canSubmitNew = canRequestPaymentRefund({
            tab: order.tab,
            paymentUuid: order.paymentUuid,
            paymentStatusCode: order.paymentStatusCode,
            tradePaymentStatus: order.tradePaymentStatus,
            refundLookup,
            refundStatus: refund?.refundStatus,
        });
        const canSubmitReady =
            order.tab === ORDER_TAB.BUY &&
            canRetryReadyRefund({
                paymentUuid: order.paymentUuid,
                refundLookup,
                refundStatus: refund?.refundStatus,
            });

        if (!refundEnabled || (!canSubmitNew && !canSubmitReady)) {
            setActionError("환불 요청을 진행할 수 없어요. 환불 상태를 다시 확인해 주세요.");
            setRefundOpen(false);
            return;
        }

        setSubmitting(true);
        setActionError("");

        const requestReason = resolveRefundRequestReason({
            paymentUuid: order.paymentUuid,
            refundStatus: refund?.refundStatus,
            submittedReason: reason,
        });
        const attempt = markRefundAttemptSubmitted(order.paymentUuid, requestReason);
        const idempotencyKey = ensureRefundIdempotencyKey(
            order.paymentUuid,
            attempt.reason ?? requestReason,
        );
        const result = await refundPayment({
            paymentUuid: order.paymentUuid,
            reason: attempt.reason ?? requestReason,
            idempotencyKey,
        });

        setSubmitting(false);

        if (!result.ok) {
            if (isLoginExpiredMessage(result.message)) {
                handleExpired(result.message);
                return;
            }

            setActionError(result.message);
            return;
        }

        if (result.refund.refundStatus === "FAILED") {
            replaceRefundIdempotencyKeyIfFailed(
                order.paymentUuid,
                result.refund.refundStatus,
                result.refund.refundUuid,
            );
            setActionError("환불이 실패했어요. 사유를 확인한 뒤 다시 요청할 수 있어요.");
            setReloadKey((key) => key + 1);
            return;
        }

        if (result.refund.refundStatus === "SUCCEEDED") {
            clearRefundIdempotencyKey(order.paymentUuid);

            try {
                const nextOrder = await getOrderById(order.id, order.tab);

                if (nextOrder) {
                    paymentRefreshRefundUuidRef.current = result.refund.refundUuid;
                    rememberOrder(
                        applyRefundedPaymentStatus(
                            keepConfirmedRefundedPayment(orderRef.current, nextOrder),
                        ),
                    );
                } else if (orderRef.current) {
                    rememberOrder(applyRefundedPaymentStatus(orderRef.current));
                }
            } catch (error) {
                const detail =
                    error instanceof Error ? error.message : "거래 상세를 불러오지 못했습니다.";

                if (isLoginExpiredMessage(detail)) {
                    handleExpired(detail);
                    return;
                }

                if (orderRef.current) {
                    rememberOrder(applyRefundedPaymentStatus(orderRef.current));
                }
            }
        }

        setRefundOpen(false);
        setMessage(
            result.refund.refundStatus === "PROCESSING"
                ? "환불 요청을 접수했어요. 처리가 끝나면 상태가 바뀝니다."
                : "환불을 요청했어요.",
        );
        setReloadKey((key) => key + 1);
    }

    async function registerShipmentAction(input: { courierName: string; trackingNumber: string }) {
        if (!order || submitting) {
            return;
        }

        setSubmitting(true);
        setActionError("");

        const result = await registerOrderShipment({
            tradeId: order.id,
            courierName: input.courierName,
            trackingNumber: input.trackingNumber,
        });

        setSubmitting(false);

        if (!result.ok) {
            if (result.expired) {
                handleExpired(result.message);
                return;
            }

            setActionError(result.message);
            return;
        }

        setShipOpen(false);
        setMessage("운송장을 등록했습니다.");
        setReloadKey((key) => key + 1);
    }

    if (loading) {
        return (
            <p className="mx-auto max-w-4xl pt-10 text-sm text-[#6B678A]">
                거래 상세를 불러오는 중이에요.
            </p>
        );
    }

    if (!order) {
        return (
            <p className="mx-auto max-w-4xl pt-10 text-sm text-[#8454E8]">
                {loadError || "거래를 찾을 수 없어요."}
            </p>
        );
    }

    const showChat = order.tab === ORDER_TAB.BUY;
    const showCancel = canCancelTrade(order);
    const refundBlocksFulfillment = Boolean(
        isRefundedTradePayment(order) || (refund && isOpenRefundStatus(refund.refundStatus)),
    );
    const showConfirm = canConfirmPurchase(order) && !refundBlocksFulfillment;
    const showReview = canWriteReview(order);
    const refundRequestEnabled = isPaymentRefundRequestEnabled();
    const refundEligible = canRequestPaymentRefund({
        tab: order.tab,
        paymentUuid: order.paymentUuid,
        paymentStatusCode: order.paymentStatusCode,
        tradePaymentStatus: order.tradePaymentStatus,
        refundLookup,
        refundStatus: refund?.refundStatus,
    });
    const readyRetryEligible =
        order.tab === ORDER_TAB.BUY &&
        canRetryReadyRefund({
            paymentUuid: order.paymentUuid,
            refundLookup,
            refundStatus: refund?.refundStatus,
        });
    const showRefund = refundRequestEnabled && refundEligible;
    const showReadyRetry = refundRequestEnabled && readyRetryEligible;
    const showRefundHold =
        !refundRequestEnabled &&
        order.tab === ORDER_TAB.BUY &&
        (refundEligible || readyRetryEligible);
    const showRegisterShipment = canRegisterShipment(order) && !refundBlocksFulfillment;
    const refundInitialReason =
        refund?.refundStatus === "READY" || refund?.refundStatus === "FAILED"
            ? (order.paymentUuid ? readRefundAttempt(order.paymentUuid)?.reason : undefined) ||
              refund.reason
            : ((order.paymentUuid ? readRefundAttempt(order.paymentUuid)?.reason : undefined) ??
              "");
    const refundReasonLocked = Boolean(
        order.paymentUuid &&
        (readyRetryEligible || isRefundReasonLocked(order.paymentUuid, refund?.refundStatus)),
    );

    return (
        <>
            <OrderDetailTemplate
                tab={order.tab}
                listFilter={listFilter}
                status={order.status}
                orderId={order.id}
                orderedAt={order.orderedAt}
                title={order.productTitle}
                actions={
                    <>
                        {message ? <p className="text-sm text-[#2F7D4A]">{message}</p> : null}
                        {isRefundedTradePayment(order) ? (
                            <p className="text-sm leading-6 text-[#6B678A]">
                                환불이 완료된 거래예요. 구매 확정과 운송장 등록은 할 수 없어요.
                            </p>
                        ) : null}
                        {refundTradePending ? (
                            <p className="text-sm leading-6 text-[#6B678A]">
                                결제는 환불됐어요. 거래 결제 상태가 환불 완료로 바뀌는지 확인하고
                                있어요.
                            </p>
                        ) : null}
                        {refundTradeTimedOut &&
                        isRefundedTradePayment(order) &&
                        order.tradePaymentStatus !== "REFUNDED" ? (
                            <p className="text-sm leading-6 text-[#6B678A]">
                                결제는 환불됐지만 거래 결제 상태가 아직 반영되지 않았어요. 잠시 후
                                주문 상세를 다시 열어 확인해 주세요.
                            </p>
                        ) : null}
                        {actionError ? (
                            <p className="text-sm text-[#8454E8]">{actionError}</p>
                        ) : null}
                        {refundError ? (
                            <p className="text-sm text-[#8454E8]">{refundError}</p>
                        ) : null}
                        <div className="flex flex-wrap gap-2">
                            <Button variant="secondary" onClick={() => setTrackOpen(true)}>
                                배송 조회
                            </Button>
                            {showChat ? (
                                <Button variant="secondary" href="/chat">
                                    채팅하기
                                </Button>
                            ) : null}
                            {showConfirm ? (
                                <Button
                                    variant="accent"
                                    onClick={() => {
                                        setActionError("");
                                        setMessage("");
                                        setConfirmOpen(true);
                                    }}
                                >
                                    구매 확정하기
                                </Button>
                            ) : null}
                            {showRegisterShipment ? (
                                <Button
                                    variant="accent"
                                    onClick={() => {
                                        setActionError("");
                                        setMessage("");
                                        setShipOpen(true);
                                    }}
                                >
                                    운송장 등록
                                </Button>
                            ) : null}
                            {showCancel ? (
                                <Button
                                    variant="secondary"
                                    onClick={() => {
                                        setActionError("");
                                        setMessage("");
                                        setCancelOpen(true);
                                    }}
                                >
                                    거래 취소
                                </Button>
                            ) : null}
                            {showRefund || showReadyRetry ? (
                                <Button
                                    variant="secondary"
                                    onClick={() => {
                                        setActionError("");
                                        setMessage("");
                                        setRefundOpen(true);
                                    }}
                                >
                                    {showReadyRetry ? "환불 다시 시도" : "결제 환불"}
                                </Button>
                            ) : null}
                            {showRefundHold ? (
                                <Button variant="secondary" disabled>
                                    결제 환불
                                </Button>
                            ) : null}
                        </div>
                        {showConfirm ? (
                            <p className="text-sm leading-6 text-[#6B678A]">
                                결제 완료 이후 구매 확정이 가능하고, 배송완료 후 5일이 지나면
                                자동으로 구매 확정됩니다. 구매 확정 이후에는 거래 취소할 수 없어요.
                            </p>
                        ) : null}
                        {showCancel && !showConfirm ? (
                            <p className="text-sm leading-6 text-[#6B678A]">
                                결제 완료 이전은 바로 취소되고, 결제 이후는 관리자 확인 후
                                처리됩니다.
                            </p>
                        ) : null}
                        {showRefund ? (
                            <p className="text-sm leading-6 text-[#6B678A]">
                                결제 완료 건은 전액 환불을 요청할 수 있어요. 환불 뒤에는 구매 확정과
                                운송장 등록이 막힙니다.
                            </p>
                        ) : null}
                        {showReadyRetry ? (
                            <p className="text-sm leading-6 text-[#6B678A]">
                                이전 환불 요청이 준비 상태로 남아 있어요. 같은 키와 사유로 다시
                                시도할 수 있어요.
                            </p>
                        ) : null}
                        {showRefundHold ? (
                            <p className="text-sm leading-6 text-[#6B678A]">
                                구매·배송 상태 검증이 맞춰지기 전까지 환불 요청은 운영에서 막아
                                두었어요.
                            </p>
                        ) : null}
                        {order.tab === ORDER_TAB.BUY &&
                        (order.paymentStatusCode === "SUCCEEDED" ||
                            order.paymentStatusCode === "REFUNDED") &&
                        refundLookup === "pending" ? (
                            <p className="text-sm leading-6 text-[#6B678A]">
                                환불 상태를 확인하는 중이에요.
                            </p>
                        ) : null}
                        {refund && isOpenRefundStatus(refund.refundStatus) ? (
                            <p className="text-sm leading-6 text-[#6B678A]">
                                환불이 진행 중이에요. 완료되면 결제 상태가 환불 완료로 바뀝니다.
                            </p>
                        ) : null}
                        {showReview ? (
                            <OrderReviewForm
                                onSubmit={() => {
                                    setMessage("리뷰 등록을 접수했어요.");
                                }}
                            />
                        ) : null}
                    </>
                }
            >
                <OrderProductSection order={order} />
                <OrderPaymentSection order={order} refund={refund} />
            </OrderDetailTemplate>
            {cancelOpen ? (
                <OrderCancelDialog
                    productTitle={order.productTitle}
                    submitting={submitting}
                    errorMessage={actionError}
                    onCancel={() => {
                        if (!submitting) {
                            setCancelOpen(false);
                        }
                    }}
                    onConfirm={(input) => {
                        void cancelTradeAction(input);
                    }}
                    onExpired={handleExpired}
                />
            ) : null}
            {refundOpen && (showRefund || showReadyRetry) ? (
                <OrderRefundDialog
                    productTitle={order.productTitle}
                    initialReason={refundInitialReason}
                    reasonLocked={refundReasonLocked}
                    submitting={submitting}
                    submitDisabled={!showRefund && !showReadyRetry}
                    errorMessage={actionError}
                    onCancel={() => {
                        if (!submitting) {
                            setRefundOpen(false);
                        }
                    }}
                    onConfirm={(reason) => {
                        void refundTradeAction(reason);
                    }}
                />
            ) : null}
            {confirmOpen ? (
                <ConfirmDialog
                    message="구매를 확정할까요? 결제 완료 이후 확정할 수 있고, 확정 뒤에는 취소할 수 없어요."
                    cancelLabel="닫기"
                    confirmLabel="구매 확정"
                    submitting={submitting}
                    onCancel={() => {
                        if (!submitting) {
                            setConfirmOpen(false);
                        }
                    }}
                    onConfirm={() => {
                        void confirmTradeAction();
                    }}
                />
            ) : null}
            {shipOpen ? (
                <ShipmentRegisterDialog
                    productTitle={order.productTitle}
                    submitting={submitting}
                    errorMessage={actionError}
                    onCancel={() => {
                        if (!submitting) {
                            setShipOpen(false);
                        }
                    }}
                    onConfirm={(input) => {
                        void registerShipmentAction(input);
                    }}
                />
            ) : null}
            {trackOpen ? (
                <TrackingDialog
                    tradeId={order.id}
                    productTitle={order.productTitle}
                    onClose={() => setTrackOpen(false)}
                    onExpired={handleExpired}
                    onLoaded={(shipment: ShipmentDetail | null) => {
                        if (!shipment) {
                            return;
                        }

                        if (orderRef.current) {
                            rememberOrder({
                                ...orderRef.current,
                                trackingNumber: shipment.trackingNumber,
                            });
                        }
                    }}
                />
            ) : null}
        </>
    );
}
