import Link from "@/components/atoms/AppLink";
import type { ReactNode } from "react";
import { Button as UiButton } from "@/components/ui/button";

const VARIANT = {
    primary: "default",
    secondary: "outline",
    ghost: "ghost",
    accent: "default",
    accentOutline: "outline",
} as const;

const SIZE = {
    md: "default",
    nav: "default",
    icon: "icon",
} as const;

export type ButtonVariant = keyof typeof VARIANT;
export type ButtonSize = keyof typeof SIZE;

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
    expanded?: boolean;
    controls?: string;
    popup?: "menu";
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
    expanded,
    controls,
    popup,
    ariaExpanded,
    ariaControls,
    onClick,
}: ButtonProps) {
    const uiVariant = VARIANT[variant];
    const uiSize = SIZE[size];
    const popupProps = {
        "aria-expanded": expanded ?? ariaExpanded,
        "aria-controls": controls ?? ariaControls,
        "aria-haspopup": popup,
    };

    if (href) {
        return (
            <UiButton asChild variant={uiVariant} size={uiSize} className={className}>
                <Link href={href} aria-label={ariaLabel} onClick={onClick} {...popupProps}>
                    {children}
                </Link>
            </UiButton>
        );
    }

    return (
        <UiButton
            type={type}
            variant={uiVariant}
            size={uiSize}
            className={className}
            disabled={disabled}
            aria-pressed={pressed}
            aria-label={ariaLabel}
            onClick={onClick}
            {...popupProps}
        >
            {children}
        </UiButton>
    );
}
