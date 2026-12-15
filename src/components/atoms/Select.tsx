import { Icon } from "@/components/atoms/Icon";

/* 언어 선택, 상품 등록 필드 */
export type SelectOption = {
    value: string;
    label: string;
};

type SelectProps = {
    id: string;
    value: string;
    options: SelectOption[];
    onChange: (value: string) => void;
    ariaLabel: string;
    required?: boolean;
    variant?: "inline" | "field";
};

export function Select({
    id,
    value,
    options,
    onChange,
    ariaLabel,
    required = false,
    variant = "inline",
}: SelectProps) {
    const select = (
        <select
            id={id}
            value={value}
            aria-label={ariaLabel}
            required={required}
            onChange={(event) => onChange(event.target.value)}
            className={
                variant === "field"
                    ? "h-10 w-full appearance-none rounded-lg border border-input bg-background px-3 pr-10 text-sm text-foreground shadow-none outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                    : "h-10 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
            }
        >
            {options.map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
    );

    if (variant === "inline") {
        return select;
    }

    return (
        <div className="relative">
            {select}
            <Icon
                name="arrow"
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 rotate-90 text-[#6f6a63]"
            />
        </div>
    );
}
