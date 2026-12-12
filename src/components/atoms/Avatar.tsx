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
    // 실패한 URL만 기억해 다른 사진으로 바꾸면 다시 로딩을 시도한다.
    const [failedImageUrl, setFailedImageUrl] = useState<string | undefined>();
    const showImage = Boolean(imageUrl) && imageUrl !== failedImageUrl;

    return (
        <span
            role="img"
            aria-label={`사용자 ${letter}`}
            className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#29264B] font-medium text-white ${SIZE_CLASS[size]}`}
        >
            {showImage ? (
                // 로컬 세션 이미지는 data URL일 수 있어 next/image 대신 img를 쓴다.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={imageUrl}
                    alt=""
                    className="h-full w-full object-cover"
                    onError={() => setFailedImageUrl(imageUrl)}
                />
            ) : (
                letter
            )}
        </span>
    );
}
