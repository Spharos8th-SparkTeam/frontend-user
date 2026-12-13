const VARIANT_CLASS = {
    pill: "rounded-full bg-clay-peach/50 py-2.5 pl-13 text-clay-navy placeholder:text-clay-muted shadow-clay-sm",
    field: "rounded-2xl border border-clay-line bg-white px-4 py-3 text-clay-navy placeholder:text-clay-muted focus:border-clay-lavender shadow-clay-sm",
} as const;

type InputProps = {
    id: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    type?: "text" | "search" | "email" | "password";
    variant?: keyof typeof VARIANT_CLASS;
    required?: boolean;
    readOnly?: boolean;
    disabled?: boolean;
    maxLength?: number;
    className?: string;
};

export function Input({
    id,
    value,
    onChange,
    placeholder,
    type = "text",
    variant = "pill",
    required = false,
    readOnly = false,
    disabled = false,
    maxLength,
    className = "",
}: InputProps) {
    return (
        <input
            id={id}
            type={type}
            value={value}
            placeholder={placeholder}
            required={required}
            readOnly={readOnly}
            disabled={disabled}
            maxLength={maxLength}
            onChange={(event) => onChange(event.target.value)}
            className={`w-full text-sm outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden ${VARIANT_CLASS[variant]} ${
                readOnly || disabled ? "bg-clay-pink/40 text-clay-muted" : ""
            } ${className}`}
        />
    );
}
