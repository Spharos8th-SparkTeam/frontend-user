import type { ReactNode } from "react";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";
import { InlineLink } from "@/components/molecules/InlineLink";

type ShopSanctionTemplateProps = {
    description?: string;
    children: ReactNode;
};

export function ShopSanctionTemplate({ description, children }: ShopSanctionTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-[720px] flex-col gap-8 pt-8 pb-16">
            <header className="flex flex-col gap-3">
                <InlineLink href="/mypage">마이페이지</InlineLink>
                <Text variant="eyebrow">SANCTIONS</Text>
                <Heading level="h2">내 상점 제재내역</Heading>
                {description ? (
                    <p className="max-w-2xl text-sm leading-6 text-[#6f6a63]">{description}</p>
                ) : null}
            </header>
            {children}
        </section>
    );
}
