import { Button } from "@/components/atoms/Button";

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
    title,
    description,
    primaryAction,
    secondaryAction,
}: HeroSectionProps) {
    return (
        <section className="flex flex-col gap-4 border-b border-border py-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 max-w-xl">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                    {title}
                </h1>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
                <Button href={primaryAction.href}>{primaryAction.label}</Button>
                <Button href={secondaryAction.href} variant="secondary">
                    {secondaryAction.label}
                </Button>
            </div>
        </section>
    );
}
