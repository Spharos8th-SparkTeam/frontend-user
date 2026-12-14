import type { ReactNode } from "react";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";
import { InlineLink } from "@/components/molecules/InlineLink";

type PaymentCheckoutTemplateProps = {
    backHref: string;
    backLabel: string;
    description?: string;
    children: ReactNode;
    actions?: ReactNode;
};

export function PaymentCheckoutTemplate({
    backHref,
    backLabel,
    description,
    children,
    actions,
}: PaymentCheckoutTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-3xl flex-col gap-8 pt-8 pb-16">
            <header className="flex flex-col gap-3">
                <InlineLink href={backHref}>{backLabel}</InlineLink>
                <Text variant="eyebrow">CHECKOUT</Text>
                <Heading level="h2">결제하기</Heading>
                {description ? (
                    <p className="max-w-2xl text-sm leading-6 text-clay-muted">{description}</p>
                ) : null}
            </header>
            <div className="flex flex-col gap-5">{children}</div>
            {actions ? <div className="flex flex-col gap-3 sm:flex-row">{actions}</div> : null}
        </section>
    );
}
