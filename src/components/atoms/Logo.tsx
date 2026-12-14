import Link from "next/link";

type LogoProps = {
    size?: "sm" | "lg";
};

export function Logo({ size = "sm" }: LogoProps) {
    const textClass =
        size === "lg"
            ? "text-5xl font-extrabold tracking-tight sm:text-6xl md:text-7xl"
            : "text-xl font-extrabold tracking-wide";

    return (
        <Link href="/" className="flex items-center gap-2" aria-label="ReSpark 홈">
            <span
                className={`font-[family-name:var(--font-nunito)] leading-none text-[#8454E8] ${textClass}`}
                style={{ fontFamily: "var(--font-nunito), Nunito, 'Noto Sans KR', sans-serif" }}
            >
                ReSpark
            </span>
        </Link>
    );
}
