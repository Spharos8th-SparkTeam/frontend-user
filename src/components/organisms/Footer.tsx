import { Logo } from "@/components/atoms/Logo";
import { Text } from "@/components/atoms/Text";
import { FooterLinkGroup, type FooterLink } from "@/components/molecules/FooterLinkGroup";

export type FooterGroup = {
    title: string;
    links: FooterLink[];
};

type FooterProps = {
    description: string;
    groups: FooterGroup[];
    supportTitle: string;
    supportLinks: FooterLink[];
    hours: string;
    email: string;
    companyLines: string[];
};

export function Footer({
    description,
    groups,
    supportTitle,
    supportLinks,
    hours,
    email,
    companyLines,
}: FooterProps) {
    return (
        <footer className="mt-auto px-3 pb-6 sm:px-4">
            <div className="clay-panel mx-auto max-w-6xl overflow-hidden rounded-[32px]">
                <div className="grid gap-10 px-6 py-12 sm:px-8 md:grid-cols-2 lg:grid-cols-4">
                    <div>
                        <Logo />
                        <Text
                            variant="caption"
                            className="mt-3 text-sm leading-6 tracking-normal text-clay-muted"
                        >
                            {description}
                        </Text>
                    </div>
                    {groups.map((group) => (
                        <FooterLinkGroup key={group.title} title={group.title} links={group.links} />
                    ))}
                    <div>
                        <FooterLinkGroup title={supportTitle} links={supportLinks} />
                        <Text
                            variant="caption"
                            className="mt-12 text-sm leading-6 tracking-normal text-clay-muted"
                        >
                            {hours}
                        </Text>
                        <Text
                            variant="caption"
                            className="mt-2 text-sm tracking-normal text-clay-muted"
                        >
                            {email}
                        </Text>
                    </div>
                </div>
                <div className="border-t border-white/60 bg-gradient-to-r from-clay-peach/25 via-transparent to-clay-lavender/25">
                    <div className="space-y-1 px-6 py-6 sm:px-8">
                        {companyLines.map((line) => (
                            <Text key={line} variant="caption" className="leading-5 text-clay-muted">
                                {line}
                            </Text>
                        ))}
                    </div>
                </div>
            </div>
        </footer>
    );
}
