import type { ReactNode } from "react";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";
import { InlineLink } from "@/components/molecules/InlineLink";

type NotificationInboxTemplateProps = {
    description: string;
    actions?: ReactNode;
    children: ReactNode;
};

export function NotificationInboxTemplate({
    description,
    actions,
    children,
}: NotificationInboxTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-[720px] flex-col gap-8 pt-8 pb-16">
            <header className="flex flex-col gap-3">
                <InlineLink href="/mypage">마이페이지</InlineLink>
                <Text variant="eyebrow">INBOX</Text>
                <Heading level="h2">알림함</Heading>
                <p className="max-w-2xl text-sm leading-6 text-[#6B678A]">{description}</p>
            </header>
            {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
            {children}
        </section>
    );
}
