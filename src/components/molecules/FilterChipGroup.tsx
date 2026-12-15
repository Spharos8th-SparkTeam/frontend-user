export type ChipOption = {
    value: string;
    label: string;
};

type FilterChipGroupProps = {
    label: string;
    value: string;
    options: ChipOption[];
    onChange: (value: string) => void;
};

export function FilterChipGroup({ label, value, options, onChange }: FilterChipGroupProps) {
    return (
        <div>
            <p className="text-sm text-clay-muted">{label}</p>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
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
                                    ? "inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg bg-foreground px-3 py-1.5 text-sm font-medium text-background whitespace-normal"
                                    : "inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-sm text-foreground whitespace-normal"
                            }
                        >
                            {selected ? <span aria-hidden="true">✓</span> : null}
                            {option.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
