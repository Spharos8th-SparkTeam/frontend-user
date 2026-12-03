export type MyPageMenuItem = {
    href: string;
    label: string;
    description: string;
};

// 설정 메뉴와 닉네임 옆 연필이 같은 화면으로 가도록 한 곳에서 관리
export const PROFILE_EDIT_HREF = "/mypage/profile";

export function getMyShopPath(memberId: string): string {
    return `/sellers/${memberId}`;
}

export function getMyShopHref(isMember: boolean, memberId?: string): string {
    if (isMember && memberId) {
        return getMyShopPath(memberId);
    }

    if (isMember) {
        return "/mypage";
    }

    return `/login?next=${encodeURIComponent("/mypage")}`;
}

export function getTradeMenuList(isMember: boolean, memberId?: string): MyPageMenuItem[] {
    return [
        {
            href: getMyShopHref(isMember, memberId),
            label: "내 상점",
            description: "판매중·완료 상품과 리뷰",
        },
        { href: "/orders?tab=buy", label: "구매 내역", description: "결제, 배송, 구매확정" },
        { href: "/orders?tab=sale", label: "판매 내역", description: "배송, 거래완료" },
        { href: "/favorites", label: "찜한 상품", description: "관심 매물" },
        { href: "/mypage/reviews", label: "받은 리뷰", description: "내가 받은 후기" },
        { href: "/chat", label: "1:1 채팅", description: "거래 대화" },
    ];
}

export const SETTING_MENU_LIST: MyPageMenuItem[] = [
    { href: PROFILE_EDIT_HREF, label: "회원 정보", description: "닉네임과 사진" },
    { href: "/mypage/addresses", label: "배송지 관리", description: "받는 주소" },
    { href: "/mypage/accounts", label: "계좌 관리", description: "정산 계좌" },
    {
        href: "/mypage/notification-settings",
        label: "알림 수신 설정",
        description: "채팅·가격 하락",
    },
    { href: "/mypage/inbox", label: "알림함", description: "받은 알림" },
    { href: "/mypage/password", label: "비밀번호", description: "인증 후 변경" },
    { href: "/mypage/sanctions", label: "제재 내역", description: "상점 제한" },
    { href: "/membership", label: "멤버십", description: "Spark VIP" },
    { href: "/mypage/withdraw", label: "회원 탈퇴", description: "계정 삭제" },
];
