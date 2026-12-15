type TextareaProps = {
    id: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    rows?: number;
    maxLength?: number;
    required?: boolean;
    disabled?: boolean;
    className?: string;
};

export function Textarea({
    id,
    value,
    onChange,
    placeholder,
    rows = 6,
    maxLength,
    required = false,
    disabled = false,
    className = "",
}: TextareaProps) {
    return (
        <textarea
            id={id}
            value={value}
            rows={rows}
            maxLength={maxLength}
            required={required}
            disabled={disabled}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
            className={`min-h-36 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm leading-6 text-foreground shadow-none outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground ${className}`}
        />
    );
}
