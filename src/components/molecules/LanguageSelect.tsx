"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/atoms/Icon";
import type { SelectOption } from "@/components/atoms/Select";
import { cn } from "@/lib/utils";

type LanguageSelectProps = {
    id: string;
    label: string;
    value: string;
    options: SelectOption[];
    onChange: (value: string) => void;
};

const SHORT_LABEL: Record<string, string> = {
    ko: "KO",
    en: "EN",
    zh: "ZH",
    ja: "JA",
};

export function LanguageSelect({ id, label, value, options, onChange }: LanguageSelectProps) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const listId = useId();
    const current = options.find((option) => option.value === value);
    const shortLabel = SHORT_LABEL[value] ?? current?.label ?? value;

    useEffect(() => {
        if (!open) {
            return;
        }

        function closeOnOutside(event: MouseEvent) {
            if (!rootRef.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        }

        function closeOnEscape(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setOpen(false);
            }
        }

        document.addEventListener("mousedown", closeOnOutside);
        document.addEventListener("keydown", closeOnEscape);

        return () => {
            document.removeEventListener("mousedown", closeOnOutside);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [open]);

    return (
        <div ref={rootRef} className="relative shrink-0">
            <button
                id={id}
                type="button"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#e4e4e0] bg-white px-2.5 text-sm text-[#1a1a1a] hover:bg-[#f4f4f2]"
                aria-label={label}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => setOpen((currentOpen) => !currentOpen)}
            >
                <Icon name="language" className="size-4" />
                <span>{shortLabel}</span>
            </button>
            {open ? (
                <ul
                    id={listId}
                    role="listbox"
                    aria-label={label}
                    className="absolute right-0 top-[calc(100%+6px)] z-50 min-w-36 overflow-hidden rounded-lg border border-border bg-card py-1 text-card-foreground shadow-md"
                >
                    {options.map((option) => {
                        const selected = option.value === value;

                        return (
                            <li key={option.value} role="presentation">
                                <button
                                    type="button"
                                    role="option"
                                    aria-selected={selected}
                                    className={cn(
                                        "flex w-full items-center px-3 py-2 text-left text-sm",
                                        selected
                                            ? "bg-accent font-medium text-accent-foreground"
                                            : "hover:bg-accent",
                                    )}
                                    onClick={() => {
                                        onChange(option.value);
                                        setOpen(false);
                                    }}
                                >
                                    {option.label}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : null}
        </div>
    );
}
