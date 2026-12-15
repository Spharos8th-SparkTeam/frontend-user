"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MyPageTemplate } from "@/components/templates/MyPageTemplate";
import { usePageLocale } from "@/components/templates/MainTemplate";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { getMyPageSummary } from "@/features/mypage/api/GetMyPageSummary";
import { EMPTY_MY_PAGE_SUMMARY, type MyPageSummary } from "@/features/mypage/model/MyPageSummary";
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
    const hub = useSearchParams().get("hub");
    const { member, clearDisplayMember } = useMemberSession();
    const ownProfile = useMemberOwnProfile(member?.memberId);
    const wishedIds = useWishedIds();
    const [summary, setSummary] = useState<MyPageSummary | null>(null);
    const [countError, setCountError] = useState("");
    const memberId = member?.memberId;
    const loggedIn = member !== null;
    const displayName = ownProfile?.nickname || member?.name;
    const displayEmail = ownProfile?.email || member?.email;

    useEffect(() => {
        if (!loggedIn) {
            setSummary(EMPTY_MY_PAGE_SUMMARY);
            setCountError("");
            return;
        }

        let cancelled = false;

        setSummary(null);
        setCountError("");

        void getMyPageSummary()
            .then((result) => {
                if (cancelled) {
                    return;
                }

                if (!result.ok) {
                    if (result.expired) {
                        clearDisplayMember();
                        return;
                    }

                    setSummary(null);
                    setCountError(result.message);
                    return;
                }

                setSummary(result.summary);
                setCountError("");
            })
            .catch((error: unknown) => {
                if (cancelled) {
                    return;
                }

                setSummary(null);
                setCountError(
                    error instanceof Error && error.message.trim() !== ""
                        ? error.message.trim()
                        : "구매·판매 건수를 불러오지 못했어요.",
                );
            });

        return () => {
            cancelled = true;
        };
    }, [clearDisplayMember, loggedIn, memberId]);

    const purchaseCount = loggedIn ? (summary?.purchaseCount ?? null) : 0;
    const saleCount = loggedIn ? (summary?.saleCount ?? null) : 0;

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
                        value: purchaseCount,
                    },
                    {
                        label: translate(locale, "myPageStatSell"),
                        value: saleCount,
                    },
                ],
                countError: loggedIn ? countError || undefined : undefined,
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
            groups={
                hub === "trade"
                    ? [
                          {
                              title: translate(locale, "myPageTradeHub"),
                              items: getTradeMenuList(locale, member !== null, member?.memberId),
                          },
                      ]
                    : hub === "info"
                      ? [
                            {
                                title: translate(locale, "myPageInfo"),
                                items: getSettingMenuList(locale),
                            },
                        ]
                      : [
                            {
                                title: translate(locale, "myPageTrade"),
                                items: getTradeMenuList(locale, member !== null, member?.memberId),
                            },
                            {
                                title: translate(locale, "myPageSettings"),
                                items: getSettingMenuList(locale),
                            },
                        ]
            }
        />
    );
}
