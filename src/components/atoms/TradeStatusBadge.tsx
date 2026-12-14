import { TRADE_STATUS, type TradeStatus } from "@/features/order/model/Order";

const STATUS_CLASS: Record<TradeStatus, string> = {
    [TRADE_STATUS.IN_PROGRESS]: "bg-[#F8E7C8] text-[#7A5C00]",
    [TRADE_STATUS.SHIPPING]: "bg-[#E8EEF8] text-[#3A5A8A]",
    [TRADE_STATUS.DELIVERED]: "bg-[#E8EEF8] text-[#3A5A8A]",
    [TRADE_STATUS.CONFIRMED]: "bg-[#E7F3EA] text-[#2F7D4A]",
    [TRADE_STATUS.SETTLED]: "bg-[#E7F3EA] text-[#2F7D4A]",
    [TRADE_STATUS.CANCEL_REQUESTED]: "bg-[#F8E7C8] text-[#7A5C00]",
    [TRADE_STATUS.CANCELLED]: "bg-[#F0E4DA] text-[#6B678A]",
};

type TradeStatusBadgeProps = {
    status: TradeStatus;
};

export function TradeStatusBadge({ status }: TradeStatusBadgeProps) {
    return (
        <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_CLASS[status]}`}
        >
            {status}
        </span>
    );
}
