import type { ReactNode } from "react";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";
import { InlineLink } from "@/components/molecules/InlineLink";

type ReceivedReviewsTemplateProps = {
    summary: string;
    description?: string;
    children: ReactNode;
};

export function ReceivedReviewsTemplate({
    summary,
    description,
    children,
}: ReceivedReviewsTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-[720px] flex-col gap-6 pt-8 pb-16">
            <header className="flex flex-col gap-3">
                <InlineLink href="/mypage">마이페이지</InlineLink>
                <Text variant="eyebrow">REVIEWS</Text>
                <Heading level="h2">받은 리뷰</Heading>
                {description ? (
                    <p className="text-sm leading-6 text-[#6B678A]">{description}</p>
                ) : null}
                <p className="text-sm font-medium text-clay-navy">{summary}</p>
            </header>
            {children}
        </section>
    );
}
