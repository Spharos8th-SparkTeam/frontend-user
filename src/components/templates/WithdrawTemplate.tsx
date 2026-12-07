import type { ReactNode } from "react";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";
import { InlineLink } from "@/components/molecules/InlineLink";

type WithdrawTemplateProps = {
    description: string;
    children: ReactNode;
};

export function WithdrawTemplate({ description, children }: WithdrawTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-xl flex-col gap-8 pt-8 pb-16">
            <header className="flex flex-col gap-3">
                <InlineLink href="/mypage">마이페이지</InlineLink>
                <Text variant="eyebrow">WITHDRAW</Text>
                <Heading level="h2">회원 탈퇴</Heading>
                <p className="max-w-2xl text-sm leading-6 text-[#6B678A]">{description}</p>
            </header>
            {children}
        </section>
    );
}
