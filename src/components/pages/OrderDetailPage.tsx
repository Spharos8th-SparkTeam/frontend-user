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
    type Order,
    type OrderFilter,
    type OrderTab,
} from "@/features/order/model/Order";
import { getRefundDetail, refundPayment } from "@/features/payment/api/PaymentApi";
import {
    canRequestPaymentRefund,
    clearRefundIdempotencyKey,
    ensureRefundIdempotencyKey,
    isOpenRefundStatus,
    isRefundReasonLocked,
    readRefundAttempt,
    replaceRefundIdempotencyKeyIfFailed,
    resolveRefundRequestReason,
    type RefundDetail,
} from "@/features/payment/model/PaymentRefund";

type OrderDetailPageProps = {
    orderId: string;
    tab: OrderTab;
    listFilter?: OrderFilter;
};

const REFUND_POLL_MAX = 8;
const REFUND_POLL_INTERVAL_MS = 2500;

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
    const refundStatusRef = useRef("");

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

        async function loadDetail() {
            if (!member) {
                setOrder(null);
                setRefund(null);
                setLoadError("로그인이 필요합니다.");
                setLoading(false);
                return;
            }

            setLoading(true);
            setLoadError("");

            try {
                const detail = await getOrderById(orderId, tab);

                if (cancelled) {
                    return;
                }

                if (!detail) {
                    setOrder(null);
                    setRefund(null);
                    setLoadError("거래를 찾을 수 없어요.");
                    return;
                }

                setOrder(detail);

                const shipmentResult = await getOrderShipment(orderId);

                if (cancelled) {
                    return;
                }

                if (!shipmentResult.ok) {
                    if (shipmentResult.expired) {
                        expireSession(shipmentResult.message);
                    }

                    return;
                }

                if (shipmentResult.shipment) {
                    setOrder({
                        ...detail,
                        trackingNumber: shipmentResult.shipment.trackingNumber,
                    });
                }
            } catch (error) {
                if (cancelled) {
                    return;
                }

                setOrder(null);
                setRefund(null);

                const detail =
                    error instanceof Error ? error.message : "거래 상세를 불러오지 못했습니다.";

                if (detail === AUTH_SESSION_EXPIRED_MESSAGE) {
                    expireSession(detail);
                    return;
                }

                setLoadError(detail);
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        void loadDetail();

        return () => {
            cancelled = true;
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
                setRefundError("");
                return;
            }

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
                    setRefundError("");
                    return;
                }

                if (isOpenRefundStatus(refundStatusRef.current) && attempts < REFUND_POLL_MAX) {
                    timer = window.setTimeout(() => {
                        void loadRefund();
                    }, REFUND_POLL_INTERVAL_MS);
                    return;
                }

                setRefundError(result.message);
                return;
            }

            setRefund(result.detail);
            refundStatusRef.current = result.detail.refundStatus;
            setRefundError("");

            if (result.detail.refundStatus === "FAILED") {
                replaceRefundIdempotencyKeyIfFailed(order.paymentUuid, result.detail.refundStatus);
            }

            if (result.detail.refundStatus === "SUCCEEDED") {
                clearRefundIdempotencyKey(order.paymentUuid);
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

        setSubmitting(true);
        setActionError("");

        const requestReason = resolveRefundRequestReason({
            paymentUuid: order.paymentUuid,
            refundStatus: refund?.refundStatus,
            submittedReason: reason,
        });
        const idempotencyKey = ensureRefundIdempotencyKey(order.paymentUuid, requestReason);
        const result = await refundPayment({
            paymentUuid: order.paymentUuid,
            reason: requestReason,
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
            replaceRefundIdempotencyKeyIfFailed(order.paymentUuid, result.refund.refundStatus);
            setActionError("환불이 실패했어요. 사유를 확인한 뒤 다시 요청할 수 있어요.");
            setReloadKey((key) => key + 1);
            return;
        }

        if (result.refund.refundStatus === "SUCCEEDED") {
            clearRefundIdempotencyKey(order.paymentUuid);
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
    const showConfirm = canConfirmPurchase(order);
    const showReview = canWriteReview(order);
    const showRefund = canRequestPaymentRefund({
        tab: order.tab,
        paymentUuid: order.paymentUuid,
        paymentStatusCode: order.paymentStatusCode,
        refundStatus: refund?.refundStatus,
    });
    const showRegisterShipment = canRegisterShipment(order);
    const refundInitialReason =
        refund?.refundStatus === "FAILED"
            ? refund.reason
            : ((order.paymentUuid ? readRefundAttempt(order.paymentUuid)?.reason : undefined) ??
              "");
    const refundReasonLocked = Boolean(
        order.paymentUuid && isRefundReasonLocked(order.paymentUuid, refund?.refundStatus),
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
                            {showRefund ? (
                                <Button
                                    variant="secondary"
                                    onClick={() => {
                                        setActionError("");
                                        setMessage("");
                                        setRefundOpen(true);
                                    }}
                                >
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
                                결제 완료 건은 전액 환불을 요청할 수 있어요. 구매 서비스의 거래 상태
                                검증은 후속입니다.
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
                                    setMessage("리뷰 등록을 접수했어요. 목업 안내입니다.");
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
            {refundOpen ? (
                <OrderRefundDialog
                    productTitle={order.productTitle}
                    initialReason={refundInitialReason}
                    reasonLocked={refundReasonLocked}
                    submitting={submitting}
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

                        setOrder((current) =>
                            current
                                ? {
                                      ...current,
                                      trackingNumber: shipment.trackingNumber,
                                  }
                                : current,
                        );
                    }}
                />
            ) : null}
        </>
    );
}
