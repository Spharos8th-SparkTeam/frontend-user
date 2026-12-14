import { Text } from "@/components/atoms/Text";
import {
    formatSanctionDateTime,
    type ShopSanction,
} from "@/features/sanction/model/Sanction";

type SanctionListProps = {
    items: ShopSanction[];
    emptyLabel: string;
};

type SanctionField = {
    label: string;
    value: string;
};

function getSanctionFields(item: ShopSanction): SanctionField[] {
    return [
        { label: "제한일시", value: formatSanctionDateTime(item.restrictedAt) },
        { label: "해제일시", value: formatSanctionDateTime(item.releasedAt) },
        { label: "제한기간", value: item.durationLabel },
        { label: "제한사유", value: item.reason },
        { label: "위반유형", value: item.violationType },
    ];
}

export function SanctionList({ items, emptyLabel }: SanctionListProps) {
    if (items.length === 0) {
        return (
            <div className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center text-sm text-[#6B678A]">
                <Text variant="caption" className="text-sm tracking-normal text-clay-muted">
                    {emptyLabel}
                </Text>
            </div>
        );
    }

    return (
        <ul className="flex flex-col gap-3">
            {items.map((item) => (
                <li
                    key={item.id}
                    className="rounded-2xl border border-clay-line bg-white px-4 py-4 text-sm leading-6 text-[#6B678A] shadow-clay-sm"
                >
                    {getSanctionFields(item).map((field) => (
                        <p key={field.label} className="text-sm leading-6 text-[#6B678A]">
                            <span className="mr-2 font-medium text-clay-navy">{field.label}</span>
                            {field.value}
                        </p>
                    ))}
                </li>
            ))}
        </ul>
    );
}
