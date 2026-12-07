import type { ReactNode } from "react";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";
import { InlineLink } from "@/components/molecules/InlineLink";

type BankAccountTemplateProps = {
    description: string;
    actions: ReactNode;
    notice?: ReactNode;
    children: ReactNode;
};

export function BankAccountTemplate({
    description,
    actions,
    notice,
    children,
}: BankAccountTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-3xl flex-col gap-8 pt-8 pb-16">
            <header className="flex flex-col gap-3">
                <InlineLink href="/mypage">마이페이지</InlineLink>
                <Text variant="eyebrow">ACCOUNT</Text>
                <Heading level="h2">계좌 관리</Heading>
                <p className="max-w-2xl text-sm leading-6 text-clay-muted">{description}</p>
                <div className="flex flex-wrap gap-2">{actions}</div>
            </header>
            {notice}
            <div className="flex flex-col gap-4">{children}</div>
        </section>
    );
}
