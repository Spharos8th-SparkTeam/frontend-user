import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
            <p className="text-sm text-muted-foreground">{label}</p>
            <div className="mt-2 flex flex-col items-start gap-2">
                <div className="flex w-full items-center gap-2">
                    <Input
                        inputMode="numeric"
                        value={min}
                        placeholder={minPlaceholder}
                        aria-label={minPlaceholder}
                        onChange={(event) => changeAmount(event.target.value, onMinChange)}
                        className="min-w-0 flex-1"
                    />
                    <span className="shrink-0 text-sm text-muted-foreground" aria-hidden="true">
                        -
                    </span>
                    <Input
                        inputMode="numeric"
                        value={max}
                        placeholder={maxPlaceholder}
                        aria-label={maxPlaceholder}
                        onChange={(event) => changeAmount(event.target.value, onMaxChange)}
                        className="min-w-0 flex-1"
                    />
                </div>
                <Button type="button" onClick={onApply}>
                    {actionLabel}
                </Button>
            </div>
            {hint ? <p className="mt-2 text-xs text-muted-foreground">{hint}</p> : null}
        </div>
    );
}
