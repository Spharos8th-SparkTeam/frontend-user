"use client";

import { MyPageTemplate } from "@/components/templates/MyPageTemplate";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { EMPTY_MY_PAGE_SUMMARY, getMyPageSummary } from "@/features/mypage/api/GetMyPageSummary";
import {
    PROFILE_EDIT_HREF,
    SETTING_MENU_LIST,
    getTradeMenuList,
} from "@/features/mypage/model/MyPageMenu";
import { useMemberOwnProfile } from "@/features/mypage/model/MemberOwnProfile";
import { useWishedIds } from "@/features/product/model/WishList";

const GUEST_AVATAR_INITIAL = "S";

export function MyPage() {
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
                eyebrow: "MY",
                title: displayName ?? "마이페이지",
                description: displayEmail ?? "로그인하면 거래와 설정이 이 계정에 모여요.",
                stats: [
                    { label: "찜", value: member ? wishedIds.size : 0 },
                    { label: "구매", value: summary.purchaseCount },
                    { label: "판매", value: summary.saleCount },
                ],
                editAction: member
                    ? { href: PROFILE_EDIT_HREF, label: "회원 정보 수정" }
                    : undefined,
                guestActions: member
                    ? undefined
                    : {
                          loginHref: "/login?next=%2Fmypage",
                          loginLabel: "로그인",
                          signupHref: "/signup",
                          signupLabel: "회원가입",
                      },
            }}
            groups={[
                {
                    title: "거래",
                    items: getTradeMenuList(member !== null, member?.memberId),
                },
                { title: "설정", items: SETTING_MENU_LIST },
            ]}
        />
    );
}
