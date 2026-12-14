import type { ReactNode } from "react";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";

type FavoritesTemplateProps = {
    description?: string;
    children: ReactNode;
};

export function FavoritesTemplate({ description, children }: FavoritesTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 pt-8 pb-16">
            <header className="flex flex-col gap-2">
                <Text variant="eyebrow">FAVORITES</Text>
                <Heading level="h2">찜한 상품</Heading>
                {description ? (
                    <p className="max-w-2xl text-sm leading-6 text-[#6B678A]">{description}</p>
                ) : null}
            </header>
            <div className="flex flex-col gap-4">{children}</div>
        </section>
    );
}
