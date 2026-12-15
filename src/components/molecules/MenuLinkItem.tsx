import Link from "@/components/atoms/AppLink";
import { Icon } from "@/components/atoms/Icon";

export type MenuLinkItemProps = {
    href: string;
    label: string;
    description: string;
};

/* 마이페이지 거래, 설정 메뉴 한 줄 */
export function MenuLinkItem({ href, label, description }: MenuLinkItemProps) {
    return (
        <Link
            href={href}
            className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#FFFFFF] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#8c4a32]"
        >
            <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium text-[#1c1917]">{label}</span>
                <span className="text-xs text-[#6f6a63]">{description}</span>
            </span>
            <Icon name="arrow" className="h-4 w-4 shrink-0 text-[#8a847c]" />
        </Link>
    );
}