import { Input as UiInput } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type InputProps = {
    id: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    type?: "text" | "search" | "email" | "password";
    variant?: "pill" | "field";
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
    variant = "field",
    required = false,
    readOnly = false,
    disabled = false,
    maxLength,
    className = "",
}: InputProps) {
    return (
        <UiInput
            id={id}
            type={type}
            value={value}
            placeholder={placeholder}
            required={required}
            readOnly={readOnly}
            disabled={disabled}
            maxLength={maxLength}
            onChange={(event) => onChange(event.target.value)}
            className={cn(variant === "pill" ? "rounded-md" : "", className)}
        />
    );
}
