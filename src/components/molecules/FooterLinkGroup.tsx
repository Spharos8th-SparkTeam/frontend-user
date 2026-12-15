import Link from "@/components/atoms/AppLink";

export type FooterLink = {
    href: string;
    label: string;
};

type FooterLinkGroupProps = {
    title: string;
    links: FooterLink[];
    inverse?: boolean;
};

export function FooterLinkGroup({ title, links, inverse = false }: FooterLinkGroupProps) {
    return (
        <div>
            <p className={inverse ? "text-sm font-semibold text-white" : "text-sm font-semibold text-foreground"}>
                {title}
            </p>
            <ul className="mt-3 space-y-2">
                {links.map((link) => (
                    <li key={`${link.href}-${link.label}`}>
                        <Link
                            href={link.href}
                            className={
                                inverse
                                    ? "text-sm text-white/65 hover:text-white"
                                    : "text-sm text-muted-foreground hover:text-foreground"
                            }
                        >
                            {link.label}
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
