import Link from "@/components/atoms/AppLink";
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
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6f6a63] hover:bg-[#f4f1eb] hover:text-[#1c1917] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c4a32]"
        >
            <Icon name="pencil" className="h-4 w-4" />
        </Link>
    );
}
