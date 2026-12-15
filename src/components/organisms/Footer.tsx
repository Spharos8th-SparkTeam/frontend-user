import { Button } from "@/components/atoms/Button";
import { Logo } from "@/components/atoms/Logo";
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
    sellHref: string;
    sellLabel: string;
};

export function Footer({
    description,
    groups,
    supportTitle,
    supportLinks,
    hours,
    email,
    companyLines,
    sellHref,
    sellLabel,
}: FooterProps) {
    return (
        <footer className="mt-auto bg-[#141413] text-white">
            <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
                <div>
                    <Logo tone="inverse" />
                    <p className="mt-3 text-sm leading-6 text-white/65">{description}</p>
                    <Button
                        href={sellHref}
                        variant="secondary"
                        className="mt-4 h-10 border-[#e4e4e0] bg-white text-[#1a1a1a] hover:bg-[#f4f4f2]"
                    >
                        {sellLabel}
                    </Button>
                </div>
                {groups.map((group) => (
                    <FooterLinkGroup
                        key={group.title}
                        title={group.title}
                        links={group.links}
                        inverse
                    />
                ))}
                <div>
                    <FooterLinkGroup title={supportTitle} links={supportLinks} inverse />
                    <p className="mt-6 text-sm leading-6 text-white/65">{hours}</p>
                    <p className="mt-1 text-sm text-white/65">{email}</p>
                </div>
            </div>
            <div className="border-t border-white/10">
                <div className="mx-auto w-full max-w-6xl space-y-1 px-4 py-4 sm:px-6">
                    {companyLines.map((line) => (
                        <p key={line} className="text-xs leading-5 text-white/45">
                            {line}
                        </p>
                    ))}
                </div>
            </div>
        </footer>
    );
}
