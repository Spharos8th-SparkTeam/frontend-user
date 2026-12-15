import type { ReactNode } from "react";

const LEVEL_CLASS = {
    h1: "text-3xl font-semibold tracking-tight text-foreground sm:text-4xl",
    h2: "text-lg font-semibold tracking-tight text-foreground sm:text-xl",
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
