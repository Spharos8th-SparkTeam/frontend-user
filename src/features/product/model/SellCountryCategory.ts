// TODO: 백엔드에 2차(국가) 카테고리 조회 API가 생기면 이 더미 UUID 매핑을 제거한다.
// docs/dummy-data.sql: cccccccc-0000-4000-a000-{topNo*100+countryNo padded 12}

const TOP_CATEGORY_ORDER = [
    "피규어/프라모델",
    "TCG",
    "레고",
    "아트토이",
    "인형",
    "스퀴시/피젯토이",
] as const;

const COUNTRY_ORDER = ["일본", "중국", "대만", "미국", "덴마크", "체코", "독일"] as const;

export function resolveSellCountryCategoryUuid(
    categoryLabel: string,
    countryName: string,
): string | undefined {
    const topNo = TOP_CATEGORY_ORDER.indexOf(categoryLabel as (typeof TOP_CATEGORY_ORDER)[number]);
    const countryNo = COUNTRY_ORDER.indexOf(countryName as (typeof COUNTRY_ORDER)[number]);

    if (topNo < 0 || countryNo < 0) {
        return undefined;
    }

    const suffix = String((topNo + 1) * 100 + (countryNo + 1)).padStart(12, "0");

    return `cccccccc-0000-4000-a000-${suffix}`;
}
