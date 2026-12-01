"use client";

import { useState } from "react";
import { Button } from "@/components/atoms/Button";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { OrderPaymentSection } from "@/components/organisms/OrderPaymentSection";
import { OrderProductSection } from "@/components/organisms/OrderProductSection";
import { OrderReviewForm } from "@/components/organisms/OrderReviewForm";
import { OrderDetailTemplate } from "@/components/templates/OrderDetailTemplate";
import {
    ORDER_LIST_ACTION,
    ORDER_TAB,
    TRADE_STATUS,
    type Order,
} from "@/features/order/model/Order";

type OrderDetailPageProps = {
    order: Order;
};

export function OrderDetailPage({ order }: OrderDetailPageProps) {
    const [cancelOpen, setCancelOpen] = useState(false);
    const [trackOpen, setTrackOpen] = useState(false);
    const [registerOpen, setRegisterOpen] = useState(false);
    const [message, setMessage] = useState("");
    const canCancel =
        order.tab === ORDER_TAB.BUY && order.status === TRADE_STATUS.IN_PROGRESS;
    const canReview =
        order.tab === ORDER_TAB.BUY && order.status === TRADE_STATUS.COMPLETED;

    return (
        <>
            <OrderDetailTemplate
                tab={order.tab}
                status={order.status}
                orderId={order.id}
                orderedAt={order.orderedAt}
                title={order.productTitle}
                actions={
                    <>
                        {message ? <p className="text-sm text-[#2F7D4A]">{message}</p> : null}
                        {canCancel ? (
                            <section className="rounded-2xl border border-[#E7DFD6] bg-white p-5 sm:p-6">
                                <Button variant="secondary" onClick={() => setCancelOpen(true)}>
                                    거래 취소 요청
                                </Button>
                                <p className="mt-3 text-sm leading-6 text-[#6F675F]">
                                    배송 완료 전 취소는 즉시 반영되고, 배송 완료 후에는 분쟁으로
                                    접수됩니다. 구매 확정 이후에는 취소할 수 없어요.
                                </p>
                            </section>
                        ) : null}
                        {canReview ? <OrderReviewForm onSubmit={() => undefined} /> : null}
                        {order.listAction === ORDER_LIST_ACTION.TRACK ? (
                            <Button variant="secondary" onClick={() => setTrackOpen(true)}>
                                배송 조회
                            </Button>
                        ) : null}
                        {order.listAction === ORDER_LIST_ACTION.REGISTER_TRACKING ? (
                            <Button variant="accent" onClick={() => setRegisterOpen(true)}>
                                운송장 등록
                            </Button>
                        ) : null}
                        {order.listAction === ORDER_LIST_ACTION.CONFIRM ? (
                            <div className="rounded-2xl border border-[#E7DFD6] bg-white p-5 sm:p-6">
                                <p className="text-sm text-[#6F675F]">
                                    배송완료 후 5일이 지나면 자동 구매확정됩니다.
                                </p>
                                <div className="mt-4">
                                    <Button
                                        variant="accent"
                                        onClick={() =>
                                            setMessage(
                                                "구매 확정을 요청했어요. 아직 서버에는 반영하지 않아요.",
                                            )
                                        }
                                    >
                                        구매 확정
                                    </Button>
                                </div>
                            </div>
                        ) : null}
                    </>
                }
            >
                <OrderProductSection order={order} />
                <OrderPaymentSection order={order} />
            </OrderDetailTemplate>
            {cancelOpen ? (
                <ConfirmDialog
                    message="거래를 취소 요청할까요? 아직 서버에는 반영하지 않아요."
                    cancelLabel="닫기"
                    confirmLabel="취소 요청"
                    onCancel={() => setCancelOpen(false)}
                    onConfirm={() => {
                        setCancelOpen(false);
                        setMessage("거래 취소 요청을 접수했어요. 목업 안내입니다.");
                    }}
                />
            ) : null}
            {trackOpen ? (
                <ConfirmDialog
                    message={`운송장 ${order.trackingNumber ?? "-"} 배송 현황을 확인할까요?`}
                    cancelLabel="닫기"
                    confirmLabel="조회"
                    onCancel={() => setTrackOpen(false)}
                    onConfirm={() => {
                        setTrackOpen(false);
                        setMessage(
                            `운송장 ${order.trackingNumber ?? "-"} 조회는 목업입니다.`,
                        );
                    }}
                />
            ) : null}
            {registerOpen ? (
                <ConfirmDialog
                    message="운송장 번호를 등록할까요? 실제 등록 API는 아직 연결하지 않았어요."
                    cancelLabel="닫기"
                    confirmLabel="등록"
                    onCancel={() => setRegisterOpen(false)}
                    onConfirm={() => {
                        setRegisterOpen(false);
                        setMessage("운송장 등록 요청을 접수했어요. 목업 안내입니다.");
                    }}
                />
            ) : null}
        </>
    );
}
