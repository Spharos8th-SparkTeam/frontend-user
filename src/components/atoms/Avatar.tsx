"use client";

import { useState } from "react";

const SIZE_CLASS = {
    sm: "h-8 w-8 text-sm",
    lg: "h-16 w-16 text-xl",
} as const;

type AvatarProps = {
    initial: string;
    size?: keyof typeof SIZE_CLASS;
    imageUrl?: string;
};

export function Avatar({ initial, size = "sm", imageUrl }: AvatarProps) {
    const letter = initial.slice(0, 1);
    const [imageFailed, setImageFailed] = useState(false);
    const showImage = Boolean(imageUrl) && !imageFailed;

    return (
        <span
            role="img"
            aria-label={`사용자 ${letter}`}
            className={`grid place-items-center overflow-hidden rounded-full bg-[#49382F] font-medium text-white ${SIZE_CLASS[size]}`}
        >
            {showImage ? (
                // 로컬 세션 이미지는 data URL일 수 있어 next/image 대신 img를 쓴다.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={imageUrl}
                    alt=""
                    className="h-full w-full object-cover"
                    onError={() => setImageFailed(true)}
                />
            ) : (
                letter
            )}
        </span>
    );
}
