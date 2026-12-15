import { Bell, MessageCircle } from "lucide-react";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon, type IconName } from "@/components/atoms/Icon";

type IconButtonWithBadgeProps = {
    icon: Extract<IconName, "bell" | "chat" | "language">;
    count: number;
    label: string;
    href?: string;
    onClick?: () => void;
};

export function IconButtonWithBadge({
    icon,
    count,
    label,
    href,
    onClick,
}: IconButtonWithBadgeProps) {
    const accessibleName = count > 0 ? `${label} ${count}` : label;
    const glyph =
        icon === "bell" ? (
            <Bell className="size-[22px]" aria-hidden />
        ) : icon === "chat" ? (
            <MessageCircle className="size-[22px]" aria-hidden />
        ) : (
            <Icon name={icon} className="!size-[22px]" />
        );

    return (
        <Button
            href={href}
            variant="ghost"
            size="icon"
            ariaLabel={accessibleName}
            onClick={onClick}
            className="relative size-10 rounded-lg [&_svg]:!size-[22px]"
        >
            {glyph}
            {count > 0 ? (
                <span className="absolute -right-1 -top-1">
                    <Badge kind="count" count={count} />
                </span>
            ) : null}
        </Button>
    );
}
