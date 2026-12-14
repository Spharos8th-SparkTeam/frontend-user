import { Button } from "@/components/atoms/Button";
import {
    formatShippingAddressLine,
    type ShippingAddress,
} from "@/features/address/model/ShippingAddress";

type ShippingAddressCardProps = {
    address: ShippingAddress;
    onEdit: (address: ShippingAddress) => void;
    onDelete: (address: ShippingAddress) => void;
};

export function ShippingAddressCard({ address, onEdit, onDelete }: ShippingAddressCardProps) {
    return (
        <article className="clay-panel rounded-clay p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#29264B]">{address.recipientName}</h3>
                {address.defaultAddress ? (
                    <span className="rounded-full bg-[#8454E8]/10 px-2.5 py-1 text-[11px] font-medium tracking-wide text-[#8454E8]">
                        기본 배송지
                    </span>
                ) : null}
            </div>
            <p className="mt-2 text-sm text-[#6B678A]">{address.phoneNumber}</p>
            <p className="mt-1 text-sm leading-6 text-[#29264B]">
                {formatShippingAddressLine(address)}
            </p>
            <div className="mt-4 flex gap-2">
                <Button variant="secondary" className="min-w-20" onClick={() => onEdit(address)}>
                    수정
                </Button>
                <Button variant="ghost" className="min-w-20" onClick={() => onDelete(address)}>
                    삭제
                </Button>
            </div>
        </article>
    );
}
