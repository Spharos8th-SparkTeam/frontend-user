"use client";

import { useRef } from "react";

type CodeDigitInputProps = {
    id: string;
    value: string;
    onChange: (value: string) => void;
    length?: number;
};

export function CodeDigitInput({ id, value, onChange, length = 6 }: CodeDigitInputProps) {
    const refs = useRef<Array<HTMLInputElement | null>>([]);
    const digits = Array.from({ length }, (_, index) => value[index] ?? "");

    function updateAt(index: number, nextDigit: string) {
        const cleaned = nextDigit.replace(/\D/g, "").slice(-1);
        const next = digits.map((digit, digitIndex) =>
            digitIndex === index ? cleaned : digit,
        );
        onChange(next.join("").slice(0, length));

        if (cleaned && index < length - 1) {
            refs.current[index + 1]?.focus();
        }
    }

    function handleKeyDown(index: number, key: string) {
        if (key === "Backspace" && !digits[index] && index > 0) {
            refs.current[index - 1]?.focus();
        }
    }

    function handlePaste(raw: string) {
        const next = raw.replace(/\D/g, "").slice(0, length);
        onChange(next);
        const focusIndex = Math.min(next.length, length - 1);
        refs.current[focusIndex]?.focus();
    }

    return (
        <div className="flex gap-2 sm:gap-3" role="group" aria-labelledby={id}>
            {digits.map((digit, index) => (
                <input
                    key={`${id}-${index}`}
                    ref={(element) => {
                        refs.current[index] = element;
                    }}
                    id={index === 0 ? id : undefined}
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    maxLength={1}
                    value={digit}
                    onChange={(event) => updateAt(index, event.target.value)}
                    onKeyDown={(event) => handleKeyDown(index, event.key)}
                    onPaste={(event) => {
                        event.preventDefault();
                        handlePaste(event.clipboardData.getData("text"));
                    }}
                    className="h-12 w-10 rounded-xl border border-clay-line bg-white/90 text-center text-lg font-semibold text-[#29264B] outline-none focus:border-[#8454E8] sm:h-14 sm:w-12"
                />
            ))}
        </div>
    );
}
