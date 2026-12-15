"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/atoms/Input";

type PasswordFieldProps = {
    id: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    visible?: boolean;
    onVisibleChange?: (visible: boolean) => void;
};

export function PasswordField({
    id,
    value,
    onChange,
    placeholder,
    required = false,
    disabled = false,
    visible,
    onVisibleChange,
}: PasswordFieldProps) {
    const [internalVisible, setInternalVisible] = useState(false);
    const shown = visible ?? internalVisible;

    function toggleVisible() {
        const next = !shown;

        if (onVisibleChange) {
            onVisibleChange(next);
            return;
        }

        setInternalVisible(next);
    }

    return (
        <div className="relative">
            <Input
                id={id}
                variant="field"
                type={shown ? "text" : "password"}
                value={value}
                placeholder={placeholder}
                required={required}
                disabled={disabled}
                onChange={onChange}
                className="pr-16"
            />
            <button
                type="button"
                className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-pressed={shown}
                aria-label={shown ? "비밀번호 숨김" : "비밀번호 표시"}
                onClick={toggleVisible}
            >
                {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
        </div>
    );
}
