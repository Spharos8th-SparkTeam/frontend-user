import Link from "next/link";
import { Icon } from "@/components/atoms/Icon";

type EditIconLinkProps = {
    href: string;
    label: string;
};

/* 닉네임 옆 수정 연필 */
export function EditIconLink({ href, label }: EditIconLinkProps) {
    return (
        <Link
            href={href}
            aria-label={label}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6B678A] hover:bg-[#FFF8F2] hover:text-[#29264B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8454E8]"
        >
            <Icon name="pencil" className="h-4 w-4" />
        </Link>
    );
}
