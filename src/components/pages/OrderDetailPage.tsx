"use client";

import { useState } from "react";
import { Button } from "@/components/atoms/Button";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { OrderPaymentSection } from "@/components/organisms/OrderPaymentSection";
import { OrderProductSection } from "@/components/organisms/OrderProductSection";
import { OrderReviewForm } from "@/components/organisms/OrderReviewForm";
import { TrackingDialog } from "@/components/organisms/TrackingDialog";
import { OrderDetailTemplate } from "@/components/templates/OrderDetailTemplate";
import {
    ORDER_FILTER,
    ORDER_TAB,
    TRADE_STATUS,
    canCancelTrade,
    canConfirmPurchase,
    canWriteReview,
    type Order,
    type OrderFilter,
} from "@/features/order/model/Order";

type OrderDetailPageProps = {
    order: Order;
    listFilter?: OrderFilter;
};

export function OrderDetailPage({
    order,
    listFilter = ORDER_FILTER.ALL,
}: OrderDetailPageProps) {
    const [cancelOpen, setCancelOpen] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [trackOpen, setTrackOpen] = useState(false);
    const [message, setMessage] = useState("");
    // 구매 상세는 모든 과정에서 배송 조회·채팅하기를 둔다. 판매는 운송장이 있을 때만 조회한다.
    const showTrack =
        order.tab === ORDER_TAB.BUY || Boolean(order.trackingNumber);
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
                    message="거래를 취소할까요? 취소 사유 입력 화면은 곧 연결하고, 지금은 요청만 접수해요."
                    cancelLabel="닫기"
                    confirmLabel="거래 취소"
                    onCancel={() => setCancelOpen(false)}
                    onConfirm={() => {
                        setCancelOpen(false);
                        setMessage("거래 취소 요청을 접수했어요. 목업 안내입니다.");
                    }}
                />
            ) : null}
            {confirmOpen ? (
                <ConfirmDialog
                    message="구매를 확정할까요? 확정 뒤에는 거래 취소할 수 없어요."
                    cancelLabel="닫기"
                    confirmLabel="구매 확정"
                    onCancel={() => setConfirmOpen(false)}
                    onConfirm={() => {
                        setConfirmOpen(false);
                        setMessage("구매 확정을 요청했어요. 아직 서버에는 반영하지 않아요.");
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
