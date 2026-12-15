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
            className="flex flex-wrap items-center gap-1"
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
                                ? "rounded-lg bg-foreground px-3 py-1.5 text-sm font-medium text-background"
                                : "rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
                        }
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}
