import { Badge, type SaleBadgeStatus } from "@/components/atoms/Badge";
import { Text } from "@/components/atoms/Text";

type PriceStatusProps = {
    price: string;
    status: SaleBadgeStatus;
    statusLabel: string;
};

export function PriceStatus({ price, status, statusLabel }: PriceStatusProps) {
    const sold = status === "sold";

    return (
        <div className="ml-0.5 mb-1.5 flex w-full flex-wrap items-center justify-between gap-2">
            <Text
                variant="price"
                className={
                    sold
                        ? "text-xl text-clay-muted line-through"
                        : "text-xl font-bold tabular-nums text-clay-navy"
                }
            >
                {price}
            </Text>
            <span className="mr-1">
                <Badge kind="status" status={status} label={statusLabel} />
            </span>
        </div>
    );
}
