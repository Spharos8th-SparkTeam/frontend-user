import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";

export type CategoryIntroProps = {
    title: string;
    description?: string;
};

export function CategoryIntro({ title, description }: CategoryIntroProps) {
    return (
        <header>
            <div className="mt-4">
                <Heading level="h2">{title}</Heading>
            </div>
            {description ? (
                <Text variant="catalog" className="mt-2 font-normal normal-case tracking-normal">
                    {description}
                </Text>
            ) : null}
        </header>
    );
}
