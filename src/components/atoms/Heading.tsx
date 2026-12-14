import type { ReactNode } from "react";

const LEVEL_CLASS = {
    h1: "text-4xl font-extrabold tracking-[-0.04em] text-clay-navy sm:text-5xl",
    h2: "text-[1.7rem] font-bold tracking-[-0.03em] text-clay-navy",
} as const;

type HeadingProps = {
    level?: keyof typeof LEVEL_CLASS;
    children: ReactNode;
    className?: string;
};

export function Heading({ level = "h2", children, className = "" }: HeadingProps) {
    const headingClass = `font-[family-name:var(--font-nunito)] ${LEVEL_CLASS[level]} ${className}`;
    const style = { fontFamily: "var(--font-nunito), Nunito, 'Noto Sans KR', sans-serif" };

    if (level === "h1") {
        return (
            <h1 className={headingClass} style={style}>
                {children}
            </h1>
        );
    }

    return (
        <h2 className={headingClass} style={style}>
            {children}
        </h2>
    );
}
