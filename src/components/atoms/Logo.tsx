import Link from "@/components/atoms/AppLink";

type LogoProps = {
    size?: "sm" | "lg";
    tone?: "default" | "inverse";
};

export function Logo({ size = "sm", tone = "default" }: LogoProps) {
    const textClass =
        size === "lg"
            ? "text-4xl font-semibold tracking-tight sm:text-5xl"
            : "text-xl font-semibold tracking-tight sm:text-2xl";
    const colorClass = tone === "inverse" ? "text-white" : "text-[#1a1a1a]";

    return (
        <Link href="/" className="flex items-center gap-2" aria-label="ReSpark 홈">
            <span
                className={`font-[family-name:var(--font-nunito)] leading-none ${colorClass} ${textClass}`}
                style={{ fontFamily: "var(--font-nunito), Nunito, 'Noto Sans KR', sans-serif" }}
            >
                ReSpark
            </span>
        </Link>
    );
}
