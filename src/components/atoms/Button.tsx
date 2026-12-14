import Link from "next/link";
import type { ReactNode } from "react";

const VARIANT_CLASS = {
    primary: [
        "bg-[#8454E8] text-white shadow-clay-sm",
        "hover:bg-[#7040D4]",
        "active:shadow-clay-pressed active:translate-y-px",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8454E8]",
        "focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFF8F2]",
        "transition-[box-shadow,transform,background-color] duration-150",
        "motion-reduce:transition-none motion-reduce:active:translate-y-0",
        "motion-reduce:active:shadow-clay-sm clay-motion",
    ].join(" "),
    secondary: [
        "border border-clay-line bg-white/90 text-[#29264B] shadow-clay-sm",
        "hover:bg-[#FFE4E8]/60",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DCCBFF]",
        "focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFF8F2]",
    ].join(" "),
    ghost: "text-[#29264B] hover:bg-white/80",
    accent: [
        "bg-[#8454E8] text-white shadow-clay-sm",
        "hover:bg-[#7040D4]",
        "active:shadow-clay-pressed",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8454E8]",
        "focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFF8F2]",
        "clay-motion",
    ].join(" "),
    accentOutline:
        "border border-[#29264B]/20 bg-white text-[#29264B] hover:bg-[#DCCBFF]/40 shadow-clay-sm",
} as const;

const SIZE_CLASS = {
    md: "min-w-0 px-5 py-2.5 text-sm",
    icon: "h-10 w-10 min-w-10 p-0 text-sm",
} as const;

export type ButtonVariant = keyof typeof VARIANT_CLASS;
export type ButtonSize = keyof typeof SIZE_CLASS;

type ButtonProps = {
    variant?: ButtonVariant;
    size?: ButtonSize;
    href?: string;
    children: ReactNode;
    className?: string;
    type?: "button" | "submit";
    disabled?: boolean;
    pressed?: boolean;
    ariaLabel?: string;
    ariaExpanded?: boolean;
    ariaControls?: string;
    onClick?: () => void;
};

export function Button({
    variant = "primary",
    size = "md",
    href,
    children,
    className = "",
    type = "button",
    disabled = false,
    pressed,
    ariaLabel,
    ariaExpanded,
    ariaControls,
    onClick,
}: ButtonProps) {
    const classNames = `inline-flex max-w-full items-center justify-center gap-1 rounded-full font-semibold whitespace-nowrap ${SIZE_CLASS[size]} ${VARIANT_CLASS[variant]} ${className}`;

    if (href) {
        return (
            <Link href={href} className={classNames} aria-label={ariaLabel} onClick={onClick}>
                {children}
            </Link>
        );
    }

    return (
        <button
            type={type}
            className={classNames}
            disabled={disabled}
            aria-pressed={pressed}
            aria-label={ariaLabel}
            aria-expanded={ariaExpanded}
            aria-controls={ariaControls}
            onClick={onClick}
        >
            {children}
        </button>
    );
}
