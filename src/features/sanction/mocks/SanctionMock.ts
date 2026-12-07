import type { ShopSanction } from "@/features/sanction/model/Sanction";

// 프로토타입(`/mypage/sanctions`) 와이어프레임 목업
export const SHOP_SANCTION_MOCK_LIST: ShopSanction[] = [
    {
        id: "sanction-1",
        // 오프셋 없는 로컬 시각으로 프로토타입 표시(2026.10.24 21:03)와 맞춘다.
        restrictedAt: "2026-10-24T21:03:00",
        releasedAt: "2026-10-27T21:03:00",
        durationLabel: "3일",
        reason: "신고 4회 누적",
        violationType: "거래 방해",
    },
];
