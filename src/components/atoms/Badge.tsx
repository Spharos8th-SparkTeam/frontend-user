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
        return (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-clay-purple px-1.5 text-[10px] font-semibold leading-4 text-white shadow-clay-sm">
                {props.count}
            </span>
        );
    }

    return (
        <span
            className={`inline-flex max-w-full min-w-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-normal shadow-clay-sm ${STATUS_CLASS[props.status]}`}
        >
            <StatusIcon status={props.status} />
            <span>{props.label}</span>
        </span>
    );
}
