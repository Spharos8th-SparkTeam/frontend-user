import Link from "@/components/atoms/AppLink";
import NextImage from "next/image";
import type { Order } from "@/features/order/model/Order";

type OrderProductSectionProps = {
    order: Order;
};

export function OrderProductSection({ order }: OrderProductSectionProps) {
    return (
        <section className="rounded-2xl border border-clay-line bg-white/90 shadow-clay-sm p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-[#6f6a63]">상품</h2>
            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
                <Link
                    href={`/products/${order.productId}`}
                    className="relative h-28 w-28 shrink-0 overflow-hidden rounded-[18px] bg-[#FFF0E8]"
                >
                    {order.productImageUrl ? (
                        <NextImage
                            src={order.productImageUrl}
                            alt={order.productTitle}
                            fill
                            sizes="112px"
                            className="object-cover"
                        />
                    ) : null}
                </Link>
                <div className="min-w-0">
                    <Link
                        href={`/products/${order.productId}`}
                        className="text-base font-semibold text-[#1c1917] hover:text-[#8c4a32]"
                    >
                        {order.productTitle}
                    </Link>
                    <p className="mt-2 text-sm text-[#6f6a63]">수량 {order.quantity}</p>
                    {order.productDescription ? (
                        <p className="mt-3 text-sm leading-6 text-[#6f6a63]">
                            {order.productDescription}
                        </p>
                    ) : null}
                </div>
            </div>
        </section>
    );
}
