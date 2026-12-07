export type ShopSanction = {
    id: string;
    // 제한이 시작된 시각
    restrictedAt: string;
    // 제한이 해제되는 시각
    releasedAt: string;
    // 표시용 제한 기간 (예: 3일)
    durationLabel: string;
    reason: string;
    // 프로토타입 와이어프레임 필드. 요구사항 정의서에는 없으나 UI에 포함
    violationType: string;
};

export const SHOP_SANCTION_HREF = "/mypage/sanctions";

export function formatSanctionDateTime(value: string): string {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const hh = String(date.getHours()).padStart(2, "0");
    const mi = String(date.getMinutes()).padStart(2, "0");

    return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;
}
