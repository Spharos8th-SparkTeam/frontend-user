import Link from "next/link";
import NextImage from "next/image";
import type { Order } from "@/features/order/model/Order";

type OrderProductSectionProps = {
    order: Order;
};

export function OrderProductSection({ order }: OrderProductSectionProps) {
    return (
        <section className="rounded-2xl border border-[#E7DFD6] bg-white p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-[#8A8178]">상품</h2>
            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
                <Link
                    href={`/products/${order.productId}`}
                    className="relative h-28 w-28 shrink-0 overflow-hidden rounded-[18px] bg-[#F4EFE9]"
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
                        className="text-base font-semibold text-[#1C1917] hover:text-[#BA5847]"
                    >
                        {order.productTitle}
                    </Link>
                    <p className="mt-2 text-sm text-[#6F675F]">수량 {order.quantity}</p>
                    {order.productDescription ? (
                        <p className="mt-3 text-sm leading-6 text-[#58473B]">
                            {order.productDescription}
                        </p>
                    ) : null}
                </div>
            </div>
        </section>
    );
}
