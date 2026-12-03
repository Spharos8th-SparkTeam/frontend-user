"use server";

import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import {
    readSellerPublicProfile,
    writeSellerPublicProfile,
    type SellerImageMode,
    type SellerPublicProfile,
} from "@/features/product/api/SellerPublicProfileStore";

export type PublishedSellerPublicProfile = SellerPublicProfile & {
    sellerId: string;
};

export async function fetchSellerPublicProfile(
    sellerId: string,
): Promise<SellerPublicProfile | undefined> {
    const trimmed = sellerId.trim();

    if (!trimmed) {
        return undefined;
    }

    return readSellerPublicProfile(trimmed);
}

// 쓰기 대상 판매자 ID는 클라이언트 입력이 아니라 인증된 회원(JWT 또는 소셜 데모)으로만 정한다.
export async function publishSellerPublicProfile(input: {
    name?: string;
    imageUrl?: string;
    imageMode: SellerImageMode;
}): Promise<PublishedSellerPublicProfile> {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        throw new Error("로그인한 회원만 상점 프로필을 수정할 수 있습니다.");
    }

    try {
        const profile = writeSellerPublicProfile(memberId, {
            name: input.name,
            imageUrl: input.imageUrl,
            imageMode: input.imageMode,
        });

        return {
            sellerId: memberId,
            ...profile,
        };
    } catch (error) {
        if (error instanceof Error && error.message.includes("로그인")) {
            throw error;
        }

        throw new Error(
            "프로필 사진 용량이 커서 저장하지 못했어요. 더 작은 사진을 선택하거나 사진을 뺀 뒤 다시 저장해 주세요.",
        );
    }
}
