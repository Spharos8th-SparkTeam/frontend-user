import Link from "@/components/atoms/AppLink";
import type { ReactNode } from "react";
import { Avatar } from "@/components/atoms/Avatar";
import {
    ORDER_TAB,
    TRADE_STATUS,
    getTradePhaseLabel,
    type Order,
} from "@/features/order/model/Order";
import type { RefundDetail } from "@/features/payment/model/PaymentRefund";
import { formatUsd } from "@/features/product/model/Product";

type OrderPaymentSectionProps = {
    order: Order;
    refund?: RefundDetail | null;
};

function InfoRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="grid gap-1 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-4">
            <dt className="text-sm text-[#6f6a63]">{label}</dt>
            <dd className="text-sm text-[#1c1917]">{value}</dd>
        </div>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="rounded-2xl border border-clay-line bg-white/90 shadow-clay-sm p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-[#6f6a63]">{title}</h2>
            <dl className="mt-4 flex flex-col gap-3">{children}</dl>
        </section>
    );
}

function PartyCard({ order }: { order: Order }) {
    const partyLabel = order.tab === ORDER_TAB.BUY ? "판매자" : "구매자";
    const profile = (
        <>
            <Avatar initial={order.counterparty.name} />
            <div>
                <p className="text-sm font-semibold text-[#1c1917]">{order.counterparty.name}</p>
                {order.counterparty.handle || order.counterparty.city ? (
                    <p className="mt-1 text-sm text-[#6f6a63]">
                        {[order.counterparty.handle, order.counterparty.city]
                            .filter(Boolean)
                            .join(" · ")}
                    </p>
                ) : null}
            </div>
        </>
    );

    return (
        <section className="rounded-2xl border border-clay-line bg-white/90 shadow-clay-sm p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-[#6f6a63]">{partyLabel}</h2>
            {order.counterparty.id ? (
                <Link
                    href={`/sellers/${order.counterparty.id}`}
                    className="mt-4 flex items-center gap-3"
                >
                    {profile}
                </Link>
            ) : (
                <div className="mt-4 flex items-center gap-3">{profile}</div>
            )}
        </section>
    );
}

function formatMoney(amount: number, currencyCode?: string): string {
    if (currencyCode && currencyCode !== "USD") {
        return `${amount} ${currencyCode}`;
    }

    return formatUsd(amount);
}

function BuySections({ order, refund }: { order: Order; refund?: RefundDetail | null }) {
    return (
        <>
            <Section title="배송지 정보">
                <InfoRow label="배송지" value={order.shippingAddress} />
                <InfoRow label="통관번호" value={order.customsCode} />
                {order.trackingNumber ? (
                    <InfoRow label="운송장 번호" value={order.trackingNumber} />
                ) : null}
            </Section>
            <Section title="결제 정보">
                <InfoRow label="상품 금액" value={formatUsd(order.price)} />
                {order.phase ? (
                    <InfoRow label="거래 상태" value={getTradePhaseLabel(order.phase)} />
                ) : null}
                {order.paymentAmount !== undefined ? (
                    <InfoRow
                        label="결제 금액"
                        value={formatMoney(order.paymentAmount, order.paymentCurrencyCode)}
                    />
                ) : null}
                {order.paymentMethod ? (
                    <InfoRow label="결제 수단" value={order.paymentMethod} />
                ) : null}
                {order.paymentStatus ? (
                    <InfoRow label="결제 상태" value={order.paymentStatus} />
                ) : null}
                {order.paidAt ? <InfoRow label="결제 일시" value={order.paidAt} /> : null}
                {order.paymentRefundedAt ? (
                    <InfoRow label="환불 일시" value={order.paymentRefundedAt} />
                ) : null}
                {refund ? (
                    <>
                        <InfoRow label="환불 상태" value={refund.refundStatusLabel} />
                        <InfoRow
                            label="환불 금액"
                            value={formatMoney(refund.refundAmount, refund.currencyCode)}
                        />
                        {refund.reason ? <InfoRow label="환불 사유" value={refund.reason} /> : null}
                        {refund.requestedAt ? (
                            <InfoRow label="환불 요청 일시" value={refund.requestedAt} />
                        ) : null}
                        {refund.refundedAt ? (
                            <InfoRow label="환불 완료 일시" value={refund.refundedAt} />
                        ) : null}
                    </>
                ) : null}
            </Section>
            {order.status === TRADE_STATUS.CANCELLED ? (
                <Section title="거래 취소 정보">
                    <InfoRow label="취소 사유" value={order.cancelReason ?? "-"} />
                    <InfoRow label="상세 메시지" value={order.cancelMessage ?? "-"} />
                    {order.paymentCancelAmount !== undefined ? (
                        <InfoRow
                            label="결제 취소 금액"
                            value={formatUsd(order.paymentCancelAmount)}
                        />
                    ) : null}
                    <InfoRow label="결제 상태" value={order.paymentCancelStatus ?? "-"} />
                    <InfoRow label="결제 취소일" value={order.paymentCancelledAt ?? "-"} />
                </Section>
            ) : null}
            <PartyCard order={order} />
        </>
    );
}

function SaleSections({ order }: { order: Order }) {
    if (order.status === TRADE_STATUS.CANCELLED) {
        return (
            <>
                <PartyCard order={order} />
                <Section title="반송·운송 정보">
                    <InfoRow label="반송지" value={order.returnAddress ?? order.shippingAddress} />
                    <InfoRow label="운송장 번호" value={order.trackingNumber ?? "-"} />
                </Section>
                <Section title="거래 취소 정보">
                    <InfoRow label="취소 사유" value={order.cancelReason ?? "-"} />
                    <InfoRow label="상세 메시지" value={order.cancelMessage ?? "-"} />
                </Section>
                <Section title="결제 정보">
                    {order.paymentMethod ? (
                        <InfoRow label="결제 수단" value={order.paymentMethod} />
                    ) : null}
                    {order.paymentStatus ? (
                        <InfoRow label="결제 상태" value={order.paymentStatus} />
                    ) : null}
                    <InfoRow label="결제 일시" value={order.paidAt ?? "-"} />
                </Section>
                <Section title="결제 취소 정보">
                    <InfoRow label="상품 금액" value={formatUsd(order.price)} />
                    <InfoRow
                        label="수수료"
                        value={order.feeAmount !== undefined ? formatUsd(order.feeAmount) : "-"}
                    />
                    <InfoRow
                        label="결제 취소 금액"
                        value={
                            order.paymentCancelAmount !== undefined
                                ? formatUsd(order.paymentCancelAmount)
                                : "-"
                        }
                    />
                    <InfoRow label="결제 상태" value={order.paymentCancelStatus ?? "-"} />
                    <InfoRow label="결제 취소일" value={order.paymentCancelledAt ?? "-"} />
                </Section>
            </>
        );
    }

    return (
        <>
            <PartyCard order={order} />
            <Section title="배송지 정보">
                <InfoRow label="배송지" value={order.shippingAddress} />
            </Section>
            <Section title="거래 정보">
                {order.phase ? (
                    <InfoRow label="거래 상태" value={getTradePhaseLabel(order.phase)} />
                ) : null}
                {order.paymentMethod ? (
                    <InfoRow label="결제 수단" value={order.paymentMethod} />
                ) : null}
                {order.paymentStatus ? (
                    <InfoRow label="결제 상태" value={order.paymentStatus} />
                ) : null}
                <InfoRow label="결제 일시" value={order.paidAt ?? "-"} />
                <InfoRow label="운송장 번호" value={order.trackingNumber ?? "-"} />
                <InfoRow
                    label="배송비"
                    value={
                        order.shippingFee !== undefined
                            ? formatUsd(order.shippingFee)
                            : formatUsd(0)
                    }
                />
            </Section>
            {order.settlementAmount !== undefined ||
            order.settlementStatus ||
            order.settlementCompletedAt ? (
                <Section title="정산 정보">
                    <InfoRow label="상품 금액" value={formatUsd(order.price)} />
                    <InfoRow
                        label="수수료"
                        value={order.feeAmount !== undefined ? formatUsd(order.feeAmount) : "-"}
                    />
                    <InfoRow
                        label="정산 금액"
                        value={
                            order.settlementAmount !== undefined
                                ? formatUsd(order.settlementAmount)
                                : "-"
                        }
                    />
                    <InfoRow label="정산 상태" value={order.settlementStatus ?? "-"} />
                    {order.settlementCompletedAt ? (
                        <InfoRow label="정산 완료일" value={order.settlementCompletedAt} />
                    ) : null}
                </Section>
            ) : (
                <Section title="거래 금액">
                    <InfoRow label="상품 금액" value={formatUsd(order.price)} />
                    <InfoRow
                        label="거래 상태"
                        value={order.status === TRADE_STATUS.CONFIRMED ? "구매 확정" : order.status}
                    />
                </Section>
            )}
        </>
    );
}

export function OrderPaymentSection({ order, refund }: OrderPaymentSectionProps) {
    if (order.tab === ORDER_TAB.BUY) {
        return <BuySections order={order} refund={refund} />;
    }

    return <SaleSections order={order} />;
}
