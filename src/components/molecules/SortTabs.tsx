import type { ChipOption } from "@/components/molecules/FilterChipGroup";

type SortTabsProps = {
    value: string;
    options: ChipOption[];
    onChange: (value: string) => void;
    ariaLabel?: string;
};

export function SortTabs({ value, options, onChange, ariaLabel = "정렬" }: SortTabsProps) {
    return (
        <div
            className="flex flex-wrap items-center gap-1 rounded-full bg-white/70 p-1 shadow-clay-sm"
            role="radiogroup"
            aria-label={ariaLabel}
        >
            {options.map((option) => {
                const selected = option.value === value;

                return (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onChange(option.value)}
                        className={
                            selected
                                ? "rounded-full bg-[#8454E8] px-3 py-1.5 text-sm font-semibold text-white"
                                : "rounded-full px-3 py-1.5 text-sm text-clay-muted hover:text-clay-navy"
                        }
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}
