type PriceRangeProps = {
    label: string;
    min: string;
    max: string;
    minPlaceholder?: string;
    maxPlaceholder?: string;
    actionLabel: string;
    hint?: string;
    onMinChange: (value: string) => void;
    onMaxChange: (value: string) => void;
    onApply: () => void;
};

function changeAmount(value: string, onChange: (value: string) => void) {
    if (value === "" || /^\d+$/.test(value)) {
        onChange(value);
    }
}

export function PriceRange({
    label,
    min,
    max,
    minPlaceholder = "최저가",
    maxPlaceholder = "최고가",
    actionLabel,
    hint,
    onMinChange,
    onMaxChange,
    onApply,
}: PriceRangeProps) {
    return (
        <div>
            <p className="text-sm text-clay-muted">{label}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                    inputMode="numeric"
                    value={min}
                    placeholder={minPlaceholder}
                    aria-label={minPlaceholder}
                    onChange={(event) => changeAmount(event.target.value, onMinChange)}
                    className="w-28 rounded-full border border-clay-line bg-white px-4 py-2 text-sm text-clay-navy outline-none placeholder:text-[#9A96B0] shadow-clay-sm focus:border-clay-lavender"
                />
                <span className="text-sm text-clay-muted" aria-hidden="true">
                    -
                </span>
                <input
                    inputMode="numeric"
                    value={max}
                    placeholder={maxPlaceholder}
                    aria-label={maxPlaceholder}
                    onChange={(event) => changeAmount(event.target.value, onMaxChange)}
                    className="w-28 rounded-full border border-clay-line bg-white px-4 py-2 text-sm text-clay-navy outline-none placeholder:text-[#9A96B0] shadow-clay-sm focus:border-clay-lavender"
                />
                <button
                    type="button"
                    onClick={onApply}
                    className="rounded-full bg-[#8454E8] px-4 py-2 text-sm font-semibold text-white shadow-clay-sm"
                >
                    {actionLabel}
                </button>
            </div>
            {hint ? <p className="mt-2 text-xs text-[#9A96B0]">{hint}</p> : null}
        </div>
    );
}
