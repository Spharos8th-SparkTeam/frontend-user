import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";

export type SignUpIntroProps = {
    title: string;
    description?: string;
    className?: string;
};

export function SignUpIntro({ title, description, className = "" }: SignUpIntroProps) {
    return (
        <header className={className}>
            <Heading level="h2">{title}</Heading>
            {description ? (
                <Text variant="catalog" className="mt-2 font-normal normal-case tracking-normal">
                    {description}
                </Text>
            ) : null}
        </header>
    );
}
