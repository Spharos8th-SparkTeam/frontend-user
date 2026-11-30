const SIZE_CLASS = {
    sm: "h-8 w-8 text-sm",
    lg: "h-16 w-16 text-xl",
} as const;

type AvatarProps = {
    initial: string;
    size?: keyof typeof SIZE_CLASS;
};

export function Avatar({ initial, size = "sm" }: AvatarProps) {
    const letter = initial.slice(0, 1);

    return (
        <span
            role="img"
            aria-label={`사용자 ${letter}`}
            className={`grid place-items-center rounded-full bg-[#49382F] font-medium text-white ${SIZE_CLASS[size]}`}
        >
            {letter}
        </span>
    );
}
