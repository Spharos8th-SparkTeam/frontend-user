import Link from "next/link";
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
                (current ? "text-[#29264B]" : "text-[#6B678A] hover:text-[#29264B]")
            }`}
        >
            {children}
        </Link>
    );
}
