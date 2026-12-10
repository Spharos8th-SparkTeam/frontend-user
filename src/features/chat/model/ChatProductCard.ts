function isPlaceholderProductTitle(title: string): boolean {
    const trimmed = title.trim();

    return trimmed === "" || trimmed === "상품";
}

// 0은 유효한 가격이다. preferred가 플레이스홀더 방의 기본 0일 때만 fallback을 쓴다.
export function pickMergedProductPrice(
    preferred: number,
    fallback: number | undefined,
    preferredTitle: string,
): number {
    if (preferred > 0 || !isPlaceholderProductTitle(preferredTitle)) {
        return preferred;
    }

    if (typeof fallback === "number" && !Number.isNaN(fallback)) {
        return fallback;
    }

    return preferred;
}

export function isChatProductPlaceholderTitle(title: string): boolean {
    return isPlaceholderProductTitle(title);
}
