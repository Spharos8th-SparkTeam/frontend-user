function isPlaceholderProductTitle(title: string): boolean {
    const trimmed = title.trim();

    return trimmed === "" || trimmed === "상품";
}

// 가격 미제공은 undefined로 두고, 실제 0은 유효한 가격으로 유지한다.
export function pickMergedProductPrice(
    preferred: number | undefined,
    fallback: number | undefined,
): number | undefined {
    if (typeof preferred === "number" && Number.isFinite(preferred)) {
        return preferred;
    }

    if (typeof fallback === "number" && Number.isFinite(fallback)) {
        return fallback;
    }

    return undefined;
}

export function isChatProductPlaceholderTitle(title: string): boolean {
    return isPlaceholderProductTitle(title);
}
