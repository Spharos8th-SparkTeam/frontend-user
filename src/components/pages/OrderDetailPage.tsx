"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { OrderPaymentSection } from "@/components/organisms/OrderPaymentSection";
import { OrderProductSection } from "@/components/organisms/OrderProductSection";
import { OrderReviewForm } from "@/components/organisms/OrderReviewForm";
import { TrackingDialog } from "@/components/organisms/TrackingDialog";
import { OrderDetailTemplate } from "@/components/templates/OrderDetailTemplate";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { getOrderById } from "@/features/order/api/GetOrderList";
import {
    ORDER_FILTER,
    ORDER_TAB,
    canCancelTrade,
    canConfirmPurchase,
    canWriteReview,
    type Order,
    type OrderFilter,
    type OrderTab,
} from "@/features/order/model/Order";

type OrderDetailPageProps = {
    orderId: string;
    tab: OrderTab;
    listFilter?: OrderFilter;
};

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
    const [trackOpen, setTrackOpen] = useState(false);
    const [message, setMessage] = useState("");

    useEffect(() => {
        let cancelled = false;

        async function loadDetail() {
            if (!member) {
                setOrder(null);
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
                    setLoadError("거래를 찾을 수 없어요.");
                    return;
                }

                setOrder(detail);
            } catch (error) {
                if (cancelled) {
                    return;
                }

                setOrder(null);

                const detail =
                    error instanceof Error
                        ? error.message
                        : "거래 상세를 불러오지 못했습니다.";

                if (detail === AUTH_SESSION_EXPIRED_MESSAGE) {
                    clearDisplayMember();
                    setLoadError(detail);
                    router.replace(
                        `/login?next=${encodeURIComponent(`/orders/${orderId}?tab=${tab}`)}`,
                    );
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
    }, [orderId, tab, member, clearDisplayMember, router]);

    if (loading) {
        return (
            <p className="mx-auto max-w-4xl pt-10 text-sm text-[#8A8178]">
                거래 상세를 불러오는 중이에요.
            </p>
        );
    }

    if (!order) {
        return (
            <p className="mx-auto max-w-4xl pt-10 text-sm text-[#BA5847]">
                {loadError || "거래를 찾을 수 없어요."}
            </p>
        );
    }

    const showTrack = order.tab === ORDER_TAB.BUY || Boolean(order.trackingNumber);
    const showChat = order.tab === ORDER_TAB.BUY;
    const showCancel = canCancelTrade(order);
    const showConfirm = canConfirmPurchase(order);
    const showReview = canWriteReview(order);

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
                        <div className="flex flex-wrap gap-2">
                            {showTrack ? (
                                <Button variant="secondary" onClick={() => setTrackOpen(true)}>
                                    배송 조회
                                </Button>
                            ) : null}
                            {showChat ? (
                                <Button variant="secondary" href="/chat">
                                    채팅하기
                                </Button>
                            ) : null}
                            {showConfirm ? (
                                <Button variant="accent" onClick={() => setConfirmOpen(true)}>
                                    구매 확정하기
                                </Button>
                            ) : null}
                            {showCancel ? (
                                <Button variant="secondary" onClick={() => setCancelOpen(true)}>
                                    거래 취소
                                </Button>
                            ) : null}
                        </div>
                        {showConfirm ? (
                            <p className="text-sm leading-6 text-[#6F675F]">
                                배송완료 후 5일이 지나면 자동으로 구매 확정됩니다. 구매 확정
                                이후에는 거래 취소할 수 없어요.
                            </p>
                        ) : null}
                        {showCancel && !showConfirm ? (
                            <p className="text-sm leading-6 text-[#6F675F]">
                                결제 완료 이전은 바로 취소되고, 배송 완료 이후는 관리자 확인 후
                                처리됩니다.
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
                <OrderPaymentSection order={order} />
            </OrderDetailTemplate>
            {cancelOpen ? (
                <ConfirmDialog
                    message="거래를 취소할까요? 취소 API는 아직 준비 중입니다."
                    cancelLabel="닫기"
                    confirmLabel="거래 취소"
                    onCancel={() => setCancelOpen(false)}
                    onConfirm={() => {
                        setCancelOpen(false);
                        setMessage("거래 취소 API는 아직 준비 중입니다.");
                    }}
                />
            ) : null}
            {confirmOpen ? (
                <ConfirmDialog
                    message="구매를 확정할까요? 확정 API는 아직 준비 중입니다."
                    cancelLabel="닫기"
                    confirmLabel="구매 확정"
                    onCancel={() => setConfirmOpen(false)}
                    onConfirm={() => {
                        setConfirmOpen(false);
                        setMessage("구매 확정 API는 아직 준비 중입니다.");
                    }}
                />
            ) : null}
            {trackOpen ? (
                <TrackingDialog
                    trackingNumber={order.trackingNumber ?? "운송장 번호 대기중"}
                    productTitle={order.productTitle}
                    onClose={() => setTrackOpen(false)}
                />
            ) : null}
        </>
    );
}
