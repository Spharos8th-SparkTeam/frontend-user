import { Check, Clock3, Package } from "lucide-react";

const STATUS_CLASS = {
    onSale: "bg-status-sale-bg text-status-sale-text",
    reserved: "bg-status-reserved-bg text-status-reserved-text",
    sold: "bg-status-sold-bg text-status-sold-text",
} as const;

export type SaleBadgeStatus = keyof typeof STATUS_CLASS;

/* 알림, 채팅 숫자 */
type CountBadgeProps = {
    kind: "count";
    count: number;
};

/* 상품 상태 : 판매중, 예약중, 판매완료 */
type StatusBadgeProps = {
    kind: "status";
    status: SaleBadgeStatus;
    label: string;
};

type BadgeProps = CountBadgeProps | StatusBadgeProps;

function StatusIcon({ status }: { status: SaleBadgeStatus }) {
    if (status === "onSale") {
        return <Check className="h-3 w-3 shrink-0" aria-hidden />;
    }

    if (status === "reserved") {
        return <Clock3 className="h-3 w-3 shrink-0" aria-hidden />;
    }

    return <Package className="h-3 w-3 shrink-0" aria-hidden />;
}

export function Badge(props: BadgeProps) {
    if (props.kind === "count") {
        const digits = String(props.count).length;
        const size = digits <= 1 ? "size-[18px]" : "size-[22px]";

        return (
            <span
                className={`inline-grid place-items-center rounded-full bg-[#1a1a1a] p-0 text-xs font-medium leading-none text-white ${size}`}
            >
                {props.count}
            </span>
        );
    }

    return (
        <span
            className={`inline-flex max-w-full min-w-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-normal ${STATUS_CLASS[props.status]}`}
        >
            <StatusIcon status={props.status} />
            <span>{props.label}</span>
        </span>
    );
}
