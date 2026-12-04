"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { FilterChipGroup } from "@/components/molecules/FilterChipGroup";
import { SortTabs } from "@/components/molecules/SortTabs";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { OrderCard } from "@/components/organisms/OrderCard";
import { OrdersTemplate } from "@/components/templates/OrdersTemplate";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { getOrderPage } from "@/features/order/api/GetOrderList";
import {
    ORDER_FILTER,
    ORDER_LIST_ACTION,
    ORDER_PAGE_SIZE,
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
    const { member, clearDisplayMember } = useMemberSession();
    const [page, setPage] = useState(1);
    const [items, setItems] = useState<Order[]>([]);
    const [total, setTotal] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [dialog, setDialog] = useState<DialogState>(null);
    const [message, setMessage] = useState("");

    useEffect(() => {
        let cancelled = false;

        async function loadOrders() {
            if (!member) {
                setItems([]);
                setTotal(0);
                setHasMore(false);
                setLoadError("로그인이 필요합니다.");
                setLoading(false);
                return;
            }

            setLoading(true);
            setLoadError("");

            try {
                const result = await getOrderPage(tab, filter, page);

                if (cancelled) {
                    return;
                }

                setItems(result.items);
                setTotal(result.total);
                setHasMore(result.hasMore);
            } catch (error) {
                if (cancelled) {
                    return;
                }

                setItems([]);
                setTotal(0);
                setHasMore(false);

                const detail =
                    error instanceof Error
                        ? error.message
                        : "거래 내역을 불러오지 못했습니다.";

                if (detail === AUTH_SESSION_EXPIRED_MESSAGE) {
                    clearDisplayMember();
                    setLoadError(detail);
                    router.replace(`/login?next=${encodeURIComponent(getOrdersHref(tab, filter))}`);
                    return;
                }

                setLoadError(detail);
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        void loadOrders();

        return () => {
            cancelled = true;
        };
    }, [tab, filter, page, member, clearDisplayMember, router]);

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
                `${dialog.order.productTitle} 구매 확정 API는 아직 준비 중입니다.`,
            );
        } else {
            setMessage(
                `${dialog.order.productTitle} 거래 취소 API는 아직 준비 중입니다.`,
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
                {loadError ? <p className="text-sm text-[#8454E8]">{loadError}</p> : null}
                {loading ? (
                    <p className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center text-sm text-[#6B678A]">
                        거래 내역을 불러오는 중이에요.
                    </p>
                ) : null}
                {!loading && !loadError && items.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center text-sm text-[#6B678A]">
                        {filter === ORDER_FILTER.ALL
                            ? "아직 거래 내역이 없어요."
                            : "이 조건에 맞는 거래가 없어요."}
                    </p>
                ) : null}
                {!loading && items.length > 0 ? (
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
                        <p className="text-center text-xs text-[#6B678A]">
                            {items.length}/{total}건 · {ORDER_PAGE_SIZE}개씩 더 보기
                        </p>
                        {hasMore ? (
                            <div className="flex justify-center">
                                <Button
                                    variant="secondary"
                                    onClick={() => setPage((prev) => prev + 1)}
                                >
                                    더 보기
                                </Button>
                            </div>
                        ) : null}
                    </>
                ) : null}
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
