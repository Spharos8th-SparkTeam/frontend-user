import type { ReactNode } from "react";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";
import { InlineLink } from "@/components/molecules/InlineLink";

type PasswordChangeTemplateProps = {
    description?: string;
    children: ReactNode;
};

export function PasswordChangeTemplate({ description, children }: PasswordChangeTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-xl flex-col gap-8 pt-8 pb-16">
            <header className="flex flex-col gap-3">
                <InlineLink href="/mypage">마이페이지</InlineLink>
                <Text variant="eyebrow">PASSWORD</Text>
                <Heading level="h2">비밀번호 변경</Heading>
                {description ? (
                    <p className="max-w-2xl text-sm leading-6 text-[#6B678A]">{description}</p>
                ) : null}
            </header>
            {children}
        </section>
    );
}
