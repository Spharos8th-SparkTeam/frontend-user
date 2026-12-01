"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FilterChipGroup } from "@/components/molecules/FilterChipGroup";
import { SortTabs } from "@/components/molecules/SortTabs";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { OrderCard } from "@/components/organisms/OrderCard";
import { OrdersTemplate } from "@/components/templates/OrdersTemplate";
import { getOrderList } from "@/features/order/api/GetOrderList";
import {
    ORDER_FILTER,
    ORDER_FILTER_OPTIONS,
    ORDER_LIST_ACTION,
    ORDER_TAB,
    ORDER_TAB_OPTIONS,
    getOrdersHref,
    type Order,
    type OrderFilter,
    type OrderListAction,
    type OrderTab,
} from "@/features/order/model/Order";

type OrdersPageProps = {
    tab: OrderTab;
    filter: OrderFilter;
};

type DialogState =
    | { kind: "track"; order: Order }
    | { kind: "confirm"; order: Order }
    | { kind: "registerTracking"; order: Order }
    | null;

export function OrdersPage({ tab, filter }: OrdersPageProps) {
    const router = useRouter();
    const [dialog, setDialog] = useState<DialogState>(null);
    const [message, setMessage] = useState("");
    const orders = useMemo(() => getOrderList(tab, filter), [tab, filter]);

    const description =
        tab === ORDER_TAB.BUY
            ? "카드를 누르면 주문 상세로 이동해요. 구매확정과 배송 조회만 목록에서 바로 할 수 있어요."
            : "주문 상세에서 정산과 통관 기록을 확인해요.";

    function changeTab(nextTab: string) {
        router.push(getOrdersHref(nextTab as OrderTab, filter));
    }

    function changeFilter(nextFilter: string) {
        router.push(getOrdersHref(tab, nextFilter as OrderFilter));
    }

    function handleAction(order: Order, action: OrderListAction) {
        if (action === ORDER_LIST_ACTION.TRACK) {
            setDialog({ kind: "track", order });
            return;
        }

        if (action === ORDER_LIST_ACTION.CONFIRM) {
            setDialog({ kind: "confirm", order });
            return;
        }

        setDialog({ kind: "registerTracking", order });
    }

    function closeDialog() {
        setDialog(null);
    }

    function confirmDialog() {
        if (!dialog) {
            return;
        }

        if (dialog.kind === "track") {
            setMessage(
                `${dialog.order.productTitle} 운송장 ${dialog.order.trackingNumber ?? "-"} 조회는 목업입니다.`,
            );
        } else if (dialog.kind === "confirm") {
            setMessage(`${dialog.order.productTitle} 구매 확정을 요청했어요. 아직 서버에는 반영하지 않아요.`);
        } else {
            setMessage(
                `${dialog.order.productTitle} 운송장 등록 화면은 곧 연결해요. 지금은 목업 안내만 보여 줘요.`,
            );
        }

        setDialog(null);
    }

    return (
        <>
            <OrdersTemplate
                description={description}
                tabs={
                    <SortTabs
                        value={tab}
                        options={[...ORDER_TAB_OPTIONS]}
                        onChange={changeTab}
                        ariaLabel="구매·판매 구분"
                    />
                }
                filters={
                    <FilterChipGroup
                        label="거래 상태"
                        value={filter}
                        options={[...ORDER_FILTER_OPTIONS]}
                        onChange={changeFilter}
                    />
                }
            >
                {message ? <p className="text-sm text-[#2F7D4A]">{message}</p> : null}
                {orders.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[#E7DFD6] bg-white px-5 py-10 text-center text-sm text-[#8A8178]">
                        {filter === ORDER_FILTER.ALL
                            ? "아직 거래 내역이 없어요."
                            : "이 조건에 맞는 거래가 없어요."}
                    </p>
                ) : (
                    orders.map((order) => (
                        <OrderCard key={order.id} order={order} onAction={handleAction} />
                    ))
                )}
            </OrdersTemplate>
            {dialog?.kind === "track" ? (
                <ConfirmDialog
                    message={`운송장 ${dialog.order.trackingNumber ?? "-"} 배송 현황을 확인할까요?`}
                    cancelLabel="닫기"
                    confirmLabel="조회"
                    onCancel={closeDialog}
                    onConfirm={confirmDialog}
                />
            ) : null}
            {dialog?.kind === "confirm" ? (
                <ConfirmDialog
                    message="구매를 확정할까요? 확정 뒤에는 취소할 수 없어요."
                    cancelLabel="닫기"
                    confirmLabel="구매 확정"
                    onCancel={closeDialog}
                    onConfirm={confirmDialog}
                />
            ) : null}
            {dialog?.kind === "registerTracking" ? (
                <ConfirmDialog
                    message="운송장 번호를 등록할까요? 실제 등록 API는 아직 연결하지 않았어요."
                    cancelLabel="닫기"
                    confirmLabel="등록"
                    onCancel={closeDialog}
                    onConfirm={confirmDialog}
                />
            ) : null}
        </>
    );
}
