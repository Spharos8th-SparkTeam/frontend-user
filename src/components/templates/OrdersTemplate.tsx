import type { ReactNode } from "react";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";

type OrdersTemplateProps = {
    description?: string;
    tabs: ReactNode;
    filters: ReactNode;
    children: ReactNode;
};

export function OrdersTemplate({ description, tabs, filters, children }: OrdersTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 pt-8 pb-16">
            <header className="flex flex-col gap-2">
                <Text variant="eyebrow">ORDERS</Text>
                <Heading level="h2">구매/판매 내역</Heading>
                {description ? (
                    <p className="max-w-2xl text-sm leading-6 text-[#6B678A]">{description}</p>
                ) : null}
            </header>
            <div className="flex flex-col gap-5">
                {tabs}
                {filters}
            </div>
            <div className="flex flex-col gap-4">{children}</div>
        </section>
    );
}
