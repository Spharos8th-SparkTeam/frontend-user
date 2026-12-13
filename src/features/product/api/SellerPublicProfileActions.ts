"use server";

import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { MEMBER_PROFILE_MISMATCH_MESSAGE } from "@/features/mypage/api/MemberProfileResult";
import { resolveMemberProfileImageUrl } from "@/features/mypage/api/ResolveMemberProfileImageUrl";
import {
    writeSellerPublicProfile,
    type SellerImageMode,
    type SellerPublicProfile,
} from "@/features/product/api/SellerPublicProfileStore";

export type PublishedSellerPublicProfile = SellerPublicProfile & {
    sellerId: string;
};

// 공개 프로필 조회는 GET /api/seller-public-profile 를 쓴다.
// 읽기용 서버 액션은 호출 후 페이지 갱신으로 클라이언트 effect 루프를 만든다.

// 쓰기 대상 판매자 ID는 인증된 회원만 쓰고, 화면이 기대한 회원과 같을 때만 저장한다.
export async function publishSellerPublicProfile(input: {
    expectedMemberId: string;
    name?: string;
    imageUrl?: string;
    imageMode: SellerImageMode;
}): Promise<PublishedSellerPublicProfile> {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        throw new Error("로그인한 회원만 상점 프로필을 수정할 수 있습니다.");
    }

    const expected = input.expectedMemberId.trim();

    if (expected === "" || expected !== memberId) {
        throw new Error(MEMBER_PROFILE_MISMATCH_MESSAGE);
    }

    try {
        const profile = writeSellerPublicProfile(memberId, {
            name: input.name,
            imageUrl: input.imageUrl,
            imageMode: input.imageMode,
        });

        return {
            sellerId: memberId,
            name: profile.name,
            // 저장은 object key, 화면 캐시는 표시 URL을 쓴다.
            imageUrl: await resolveMemberProfileImageUrl(profile.imageUrl),
        };
    } catch (error) {
        if (error instanceof Error && error.message.includes("로그인")) {
            throw error;
        }

        if (error instanceof Error && error.message === MEMBER_PROFILE_MISMATCH_MESSAGE) {
            throw error;
        }

        throw new Error(
            "프로필 사진 용량이 커서 저장하지 못했어요. 더 작은 사진을 선택하거나 사진을 뺀 뒤 다시 저장해 주세요.",
        );
    }
}
