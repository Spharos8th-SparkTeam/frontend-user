import { Avatar } from "@/components/atoms/Avatar";
import { ORDER_TAB, type Order } from "@/features/order/model/Order";
import { formatUsd } from "@/features/product/model/Product";
import Link from "next/link";

type OrderPaymentSectionProps = {
    order: Order;
};

function InfoRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="grid gap-1 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-4">
            <dt className="text-sm text-[#8A8178]">{label}</dt>
            <dd className="text-sm text-[#1C1917]">{value}</dd>
        </div>
    );
}

export function OrderPaymentSection({ order }: OrderPaymentSectionProps) {
    const partyLabel = order.tab === ORDER_TAB.BUY ? "판매자" : "구매자";

    return (
        <section className="rounded-2xl border border-[#E7DFD6] bg-white p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-[#8A8178]">거래 및 결제</h2>
            <dl className="mt-4 flex flex-col gap-3">
                <InfoRow label="상품 금액" value={formatUsd(order.price)} />
                <InfoRow label="결제 수단" value={order.paymentMethod} />
                <InfoRow label="배송지" value={order.shippingAddress} />
                <InfoRow label="통관번호" value={order.customsCode} />
                {order.trackingNumber ? (
                    <InfoRow label="운송장" value={order.trackingNumber} />
                ) : null}
                {order.settlementAmount !== undefined && order.settlementLabel ? (
                    <InfoRow
                        label="정산"
                        value={`${order.settlementLabel} ${formatUsd(order.settlementAmount)}`}
                    />
                ) : null}
            </dl>
            <div className="mt-6 border-t border-[#E7DFD6] pt-5">
                <p className="text-sm text-[#8A8178]">{partyLabel}</p>
                <Link
                    href={`/sellers/${order.counterparty.id}`}
                    className="mt-3 flex items-center gap-3"
                >
                    <Avatar initial={order.counterparty.name} />
                    <div>
                        <p className="text-sm font-semibold text-[#1C1917]">
                            {order.counterparty.name}
                        </p>
                        <p className="mt-1 text-sm text-[#6F675F]">
                            {order.counterparty.handle} · {order.counterparty.city}
                        </p>
                    </div>
                </Link>
            </div>
        </section>
    );
}
