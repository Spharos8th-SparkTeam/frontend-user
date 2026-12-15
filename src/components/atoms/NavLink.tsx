import Link from "@/components/atoms/AppLink";
import type { ReactNode } from "react";

type NavLinkProps = {
    href: string;
    children: ReactNode;
    current?: boolean;
    className?: string;
};

export function NavLink({ href, children, current = false, className = "" }: NavLinkProps) {
    return (
        <Link
            href={href}
            aria-current={current ? "page" : undefined}
            className={`text-sm font-semibold ${
                className ||
                (current ? "text-[#1c1917]" : "text-[#6f6a63] hover:text-[#1c1917]")
            }`}
        >
            {children}
        </Link>
    );
}
