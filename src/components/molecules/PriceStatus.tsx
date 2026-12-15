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
        <div className="mb-1 flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <Text
                variant="price"
                className={
                    sold
                        ? "min-w-0 text-clay-muted line-through"
                        : "min-w-0 font-semibold tabular-nums text-price"
                }
            >
                {price}
            </Text>
            <Badge kind="status" status={status} label={statusLabel} />
        </div>
    );
}
