import type { ReactNode } from "react";

const VARIANT_CLASS = {
    eyebrow: "text-[11px] font-medium tracking-[0.14em] text-muted-foreground",
    price: "text-base font-semibold tabular-nums tracking-tight text-price",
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
