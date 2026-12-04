import { Button } from "@/components/atoms/Button";
import { Logo } from "@/components/atoms/Logo";
import { Text } from "@/components/atoms/Text";

type HeroAction = {
    href: string;
    label: string;
};

type HeroSectionProps = {
    eyebrow: string;
    title: string;
    description: string;
    primaryAction: HeroAction;
    secondaryAction: HeroAction;
};

export function HeroSection({
    eyebrow,
    title,
    description,
    primaryAction,
    secondaryAction,
}: HeroSectionProps) {
    return (
        <section className="clay-panel relative mt-15 mx-auto max-w-3xl overflow-hidden rounded-[36px] px-6 py-14 text-center sm:px-10 sm:py-20">
            <div
                className="pointer-events-none absolute -left-8 top-8 h-28 w-28 rounded-full bg-clay-butter/70 shadow-clay-sm"
                aria-hidden
            />
            <div
                className="pointer-events-none absolute -right-6 bottom-10 h-24 w-24 rounded-full bg-clay-pink/80 shadow-clay-sm"
                aria-hidden
            />
            <div
                className="pointer-events-none absolute right-16 top-6 h-14 w-14 rounded-full bg-clay-lavender/90 shadow-clay-sm"
                aria-hidden
            />

            <Text variant="eyebrow">{eyebrow}</Text>
            <div className="relative mt-5 flex justify-center">
                <Logo size="lg" />
            </div>
            <p
                className="relative mt-5 text-xl font-bold text-clay-navy sm:text-2xl"
                style={{ fontFamily: "var(--font-nunito), Nunito, 'Noto Sans KR', sans-serif" }}
            >
                {title}
            </p>
            <Text
                variant="caption"
                className="relative mx-auto mt-4 max-w-lg text-sm font-medium tracking-normal text-clay-muted sm:text-base"
            >
                {description}
            </Text>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
                <Button href={primaryAction.href}>{primaryAction.label}</Button>
                <Button href={secondaryAction.href} variant="secondary">
                    {secondaryAction.label}
                </Button>
            </div>
        </section>
    );
}
