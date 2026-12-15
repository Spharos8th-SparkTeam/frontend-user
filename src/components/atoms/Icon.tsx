import {
    Bell,
    Bold,
    Camera,
    Check,
    ChevronRight,
    Globe,
    Heart,
    Italic,
    Link2,
    List,
    ListOrdered,
    Menu,
    MessageCircle,
    Pencil,
    Plus,
    Search,
    Underline,
    X,
    type LucideIcon,
} from "lucide-react";

const ICON_MAP = {
    camera: Camera,
    check: Check,
    search: Search,
    bell: Bell,
    chat: MessageCircle,
    pencil: Pencil,
    heart: Heart,
    arrow: ChevronRight,
    language: Globe,
    plus: Plus,
    bold: Bold,
    italic: Italic,
    underline: Underline,
    list: List,
    listOrdered: ListOrdered,
    link: Link2,
    menu: Menu,
    close: X,
} as const satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICON_MAP;

type IconProps = {
    name: IconName;
    filled?: boolean;
    className?: string;
};

export function Icon({ name, filled = false, className = "h-5 w-5" }: IconProps) {
    const Lucide = ICON_MAP[name];
    const heartFilled = name === "heart" && filled;

    return (
        <Lucide
            className={className}
            aria-hidden="true"
            fill={heartFilled ? "currentColor" : "none"}
        />
    );
}
