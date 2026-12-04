import type { ReactNode } from "react";

const VARIANT_CLASS = {
    eyebrow: "text-[11px] font-semibold tracking-[0.2em] text-clay-purple",
    price: "text-base font-bold tabular-nums tracking-tight text-clay-navy",
    caption: "font-medium text-[14px] tracking-wide text-clay-muted",
    catalog: "text-[12px] tracking-wide text-clay-muted",
} as const;

export type TextVariant = keyof typeof VARIANT_CLASS;

type TextProps = {
    variant: TextVariant;
    children: ReactNode;
    className?: string;
};

export function Text({ variant, children, className = "" }: TextProps) {
    return <p className={`${VARIANT_CLASS[variant]} ${className}`}>{children}</p>;
}
