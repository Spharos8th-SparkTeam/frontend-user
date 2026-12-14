import { Avatar } from "@/components/atoms/Avatar";
import { Button } from "@/components/atoms/Button";

type UserMenuButtonProps = {
    name: string;
    imageUrl?: string;
    fallbackImageUrl?: string;
    onClick?: () => void;
};

export function UserMenuButton({ name, imageUrl, fallbackImageUrl, onClick }: UserMenuButtonProps) {
    return (
        <Button
            variant="ghost"
            ariaLabel={`${name} 메뉴`}
            onClick={onClick}
            className="gap-3 px-2 sm:px-5"
        >
            <Avatar initial={name} imageUrl={imageUrl} fallbackImageUrl={fallbackImageUrl} />
            <span className="hidden max-w-[7rem] truncate text-sm font-medium text-slate-900 sm:inline">
                {name}
            </span>
        </Button>
    );
}
