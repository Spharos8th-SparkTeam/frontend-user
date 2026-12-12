"use client";

import { MyPageTemplate } from "@/components/templates/MyPageTemplate";
import { usePageLocale } from "@/components/templates/MainTemplate";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { EMPTY_MY_PAGE_SUMMARY, getMyPageSummary } from "@/features/mypage/api/GetMyPageSummary";
import {
    PROFILE_EDIT_HREF,
    getSettingMenuList,
    getTradeMenuList,
} from "@/features/mypage/model/MyPageMenu";
import { useMemberOwnProfile } from "@/features/mypage/model/MemberOwnProfile";
import { useWishedIds } from "@/features/product/model/WishList";
import { translate } from "@/shared/config/Locale";

const GUEST_AVATAR_INITIAL = "S";

export function MyPage() {
    const locale = usePageLocale();
    const { member } = useMemberSession();
    const ownProfile = useMemberOwnProfile(member?.memberId);
    const wishedIds = useWishedIds();
    const summary = member ? getMyPageSummary() : EMPTY_MY_PAGE_SUMMARY;
    const displayName = ownProfile?.nickname || member?.name;
    const displayEmail = ownProfile?.email || member?.email;

    return (
        <MyPageTemplate
            profile={{
                avatarInitial: displayName ?? GUEST_AVATAR_INITIAL,
                avatarImageUrl: member ? ownProfile?.imageUrl : undefined,
                avatarFallbackImageUrl: member ? member.imageUrl : undefined,
                eyebrow: "MY",
                title: displayName ?? (member ? member.name : translate(locale, "myPageTitle")),
                description:
                    displayEmail ??
                    (member ? member.email : translate(locale, "myPageGuestDescription")),
                stats: [
                    {
                        label: translate(locale, "myPageStatWish"),
                        value: member ? wishedIds.size : 0,
                    },
                    {
                        label: translate(locale, "myPageStatBuy"),
                        value: summary.purchaseCount,
                    },
                    {
                        label: translate(locale, "myPageStatSell"),
                        value: summary.saleCount,
                    },
                ],
                editAction: member
                    ? {
                          href: PROFILE_EDIT_HREF,
                          label: translate(locale, "myPageEditProfile"),
                      }
                    : undefined,
                guestActions: member
                    ? undefined
                    : {
                          loginHref: "/login?next=%2Fmypage",
                          loginLabel: translate(locale, "login"),
                          signupHref: "/signup",
                          signupLabel: translate(locale, "signup"),
                      },
            }}
            groups={[
                {
                    title: translate(locale, "myPageTrade"),
                    items: getTradeMenuList(locale, member !== null, member?.memberId),
                },
                {
                    title: translate(locale, "myPageSettings"),
                    items: getSettingMenuList(locale),
                },
            ]}
        />
    );
}
