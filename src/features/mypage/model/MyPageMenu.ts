import { translate, type LocaleId } from "@/shared/config/Locale";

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

export function getTradeMenuList(
    locale: LocaleId,
    isMember: boolean,
    memberId?: string,
): MyPageMenuItem[] {
    return [
        {
            href: getMyShopHref(isMember, memberId),
            label: translate(locale, "myPageMyShop"),
            description: translate(locale, "myPageMyShopDesc"),
        },
        {
            href: "/orders?tab=buy",
            label: translate(locale, "myPagePurchaseHistory"),
            description: translate(locale, "myPagePurchaseHistoryDesc"),
        },
        {
            href: "/orders?tab=sale",
            label: translate(locale, "myPageSaleHistory"),
            description: translate(locale, "myPageSaleHistoryDesc"),
        },
        {
            href: "/favorites",
            label: translate(locale, "myPageFavorites"),
            description: translate(locale, "myPageFavoritesDesc"),
        },
        {
            href: "/mypage/reviews",
            label: translate(locale, "myPageReceivedReviews"),
            description: translate(locale, "myPageReceivedReviewsDesc"),
        },
        {
            href: "/chat",
            label: translate(locale, "myPageChat"),
            description: translate(locale, "myPageChatDesc"),
        },
    ];
}

export function getSettingMenuList(locale: LocaleId): MyPageMenuItem[] {
    return [
        {
            href: PROFILE_EDIT_HREF,
            label: translate(locale, "myPageMemberInfo"),
            description: translate(locale, "myPageMemberInfoDesc"),
        },
        {
            href: "/mypage/addresses",
            label: translate(locale, "myPageAddresses"),
            description: translate(locale, "myPageAddressesDesc"),
        },
        {
            href: "/mypage/accounts",
            label: translate(locale, "myPageAccounts"),
            description: translate(locale, "myPageAccountsDesc"),
        },
        {
            href: "/mypage/notification-settings",
            label: translate(locale, "myPageNotificationSettings"),
            description: translate(locale, "myPageNotificationSettingsDesc"),
        },
        {
            href: "/mypage/inbox",
            label: translate(locale, "myPageInbox"),
            description: translate(locale, "myPageInboxDesc"),
        },
        {
            href: "/mypage/password",
            label: translate(locale, "myPagePassword"),
            description: translate(locale, "myPagePasswordDesc"),
        },
        {
            href: "/mypage/sanctions",
            label: translate(locale, "myPageSanctions"),
            description: translate(locale, "myPageSanctionsDesc"),
        },
        {
            href: "/membership",
            label: translate(locale, "myPageMembership"),
            description: translate(locale, "myPageMembershipDesc"),
        },
        {
            href: "/mypage/withdraw",
            label: translate(locale, "myPageWithdraw"),
            description: translate(locale, "myPageWithdrawDesc"),
        },
    ];
}
