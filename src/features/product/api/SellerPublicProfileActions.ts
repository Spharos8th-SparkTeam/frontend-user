"use server";

import {
    readSellerPublicProfile,
    writeSellerPublicProfile,
    type SellerImageMode,
    type SellerPublicProfile,
} from "@/features/product/api/SellerPublicProfileStore";

export async function fetchSellerPublicProfile(
    sellerId: string,
): Promise<SellerPublicProfile | undefined> {
    return readSellerPublicProfile(sellerId);
}

// 프로필 사진은 판매자 공개 프로필에만 한 번 저장한다.
export async function publishSellerPublicProfile(input: {
    sellerId: string;
    name?: string;
    imageUrl?: string;
    imageMode: SellerImageMode;
}): Promise<SellerPublicProfile> {
    const sellerId = input.sellerId.trim();

    if (!sellerId) {
        throw new Error("판매자 정보가 올바르지 않습니다.");
    }

    try {
        return writeSellerPublicProfile(sellerId, {
            name: input.name,
            imageUrl: input.imageUrl,
            imageMode: input.imageMode,
        });
    } catch {
        throw new Error(
            "프로필 사진 용량이 커서 저장하지 못했어요. 더 작은 사진을 선택하거나 사진을 뺀 뒤 다시 저장해 주세요.",
        );
    }
}
