"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { FilterChipGroup } from "@/components/molecules/FilterChipGroup";
import { SortTabs } from "@/components/molecules/SortTabs";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { OrderCard } from "@/components/organisms/OrderCard";
import { OrdersTemplate } from "@/components/templates/OrdersTemplate";
import { getOrderPage } from "@/features/order/api/GetOrderList";
import {
    ORDER_FILTER,
    ORDER_LIST_ACTION,
    ORDER_TAB,
    ORDER_TAB_OPTIONS,
    getFilterOptions,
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
    | { kind: "confirm"; order: Order }
    | { kind: "cancel"; order: Order }
    | null;

export function OrdersPage({ tab, filter }: OrdersPageProps) {
    const router = useRouter();
    const [page, setPage] = useState(1);
    const [dialog, setDialog] = useState<DialogState>(null);
    const [message, setMessage] = useState("");
    const { items, hasMore, total } = useMemo(
        () => getOrderPage(tab, filter, page),
        [tab, filter, page],
    );

    const description =
        tab === ORDER_TAB.BUY
            ? "진행 중 거래만 목록에서 구매 확정과 거래 취소를 할 수 있어요. 카드 전체는 상세로 이동해요."
            : "판매 상태와 판매 날짜를 함께 확인할 수 있어요. 배송 조회는 상세에서 택배사 API로 연동할 예정이에요.";

    function changeTab(nextTab: string) {
        setPage(1);
        setMessage("");
        router.push(getOrdersHref(nextTab as OrderTab, filter));
    }

    function changeFilter(nextFilter: string) {
        setPage(1);
        setMessage("");
        router.push(getOrdersHref(tab, nextFilter as OrderFilter));
    }

    function handleAction(order: Order, action: OrderListAction) {
        if (action === ORDER_LIST_ACTION.CONFIRM) {
            setDialog({ kind: "confirm", order });
            return;
        }

        setDialog({ kind: "cancel", order });
    }

    function closeDialog() {
        setDialog(null);
    }

    function confirmDialog() {
        if (!dialog) {
            return;
        }

        if (dialog.kind === "confirm") {
            setMessage(
                `${dialog.order.productTitle} 구매 확정을 요청했어요. 아직 서버에는 반영하지 않아요.`,
            );
        } else {
            setMessage(
                `${dialog.order.productTitle} 거래 취소 요청을 접수했어요. 취소 사유 입력 화면은 곧 연결해요.`,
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
                        options={[...getFilterOptions(tab)]}
                        onChange={changeFilter}
                    />
                }
            >
                {message ? <p className="text-sm text-[#2F7D4A]">{message}</p> : null}
                {items.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[#E7DFD6] bg-white px-5 py-10 text-center text-sm text-[#8A8178]">
                        {filter === ORDER_FILTER.ALL
                            ? "아직 거래 내역이 없어요."
                            : "이 조건에 맞는 거래가 없어요."}
                    </p>
                ) : (
                    <>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                            {items.map((order) => (
                                <OrderCard
                                    key={order.id}
                                    order={order}
                                    listFilter={filter}
                                    onAction={handleAction}
                                />
                            ))}
                        </div>
                        <p className="text-center text-xs text-[#8A8178]">
                            {items.length}/{total}건
                        </p>
                        {hasMore ? (
                            <div className="flex justify-center">
                                <Button variant="secondary" onClick={() => setPage((prev) => prev + 1)}>
                                    더 보기
                                </Button>
                            </div>
                        ) : null}
                    </>
                )}
            </OrdersTemplate>
            {dialog?.kind === "confirm" ? (
                <ConfirmDialog
                    message="구매를 확정할까요? 배송완료 후 5일이 지나면 자동 구매확정되며, 확정 뒤에는 취소할 수 없어요."
                    cancelLabel="닫기"
                    confirmLabel="구매 확정"
                    onCancel={closeDialog}
                    onConfirm={confirmDialog}
                />
            ) : null}
            {dialog?.kind === "cancel" ? (
                <ConfirmDialog
                    message="거래를 취소할까요? 결제 완료 이전은 바로 반영되고, 배송 완료 이후는 관리자 확인이 필요해요."
                    cancelLabel="닫기"
                    confirmLabel="거래 취소"
                    onCancel={closeDialog}
                    onConfirm={confirmDialog}
                />
            ) : null}
        </>
    );
}
