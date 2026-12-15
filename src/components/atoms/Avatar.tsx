"use client";

import { useState } from "react";
import { User } from "lucide-react";

const SIZE_CLASS = {
    sm: "h-8 w-8 text-sm",
    md: "size-9 text-sm",
    lg: "h-16 w-16 text-xl",
} as const;

type AvatarProps = {
    initial?: string;
    size?: keyof typeof SIZE_CLASS;
    imageUrl?: string;
    fallbackImageUrl?: string;
    label?: string;
};

export function Avatar({
    initial = "",
    size = "sm",
    imageUrl,
    fallbackImageUrl,
    label,
}: AvatarProps) {
    const letter = initial.slice(0, 1);
    // 실패한 URL만 기억해 다른 사진으로 바꾸면 다시 로딩을 시도한다.
    const [failedImageUrl, setFailedImageUrl] = useState<string | undefined>();
    const [failedFallbackImageUrl, setFailedFallbackImageUrl] = useState<string | undefined>();
    const showPrimary = Boolean(imageUrl) && imageUrl !== failedImageUrl;
    const showFallback =
        !showPrimary &&
        Boolean(fallbackImageUrl) &&
        fallbackImageUrl !== imageUrl &&
        fallbackImageUrl !== failedFallbackImageUrl;
    const displayUrl = showPrimary ? imageUrl : showFallback ? fallbackImageUrl : undefined;

    return (
        <span
            role="img"
            aria-label={label ?? (letter ? `사용자 ${letter}` : "프로필")}
            className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#1c1917] font-medium text-white ${SIZE_CLASS[size]}`}
        >
            {displayUrl ? (
                // 로컬 세션 이미지는 data URL일 수 있어 next/image 대신 img를 쓴다.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={displayUrl}
                    alt=""
                    className="h-full w-full object-cover"
                    onError={() => {
                        if (showPrimary) {
                            setFailedImageUrl(imageUrl);
                            return;
                        }

                        setFailedFallbackImageUrl(fallbackImageUrl);
                    }}
                />
            ) : letter ? (
                letter
            ) : (
                <User className="size-[22px]" aria-hidden />
            )}
        </span>
    );
}
