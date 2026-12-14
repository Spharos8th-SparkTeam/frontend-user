"use client";

import { useState } from "react";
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
                className="absolute top-1/2 right-4 -translate-y-1/2 text-xs font-medium text-[#6B678A]"
                aria-pressed={shown}
                aria-label={shown ? "비밀번호 숨김" : "비밀번호 표시"}
                onClick={toggleVisible}
            >
                {shown ? "숨김" : "표시"}
            </button>
        </div>
    );
}
