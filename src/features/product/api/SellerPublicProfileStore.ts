import type { Seller } from "@/features/product/model/Seller";

export type SellerPublicProfile = {
    name?: string;
    imageUrl?: string;
};

export type SellerImageMode = "omit" | "set" | "clear";

// 같은 Next 서버를 쓰는 다른 브라우저 방문자도 seller.imageUrl로 사진을 볼 수 있게 서버 메모리에 둔다.
const profiles = new Map<string, SellerPublicProfile>();

function isPersistableImageUrl(value: string | undefined): value is string {
    return Boolean(
        value &&
            (value.startsWith("data:image/") ||
                value.startsWith("http://") ||
                value.startsWith("https://")),
    );
}

export function readSellerPublicProfile(sellerId: string): SellerPublicProfile | undefined {
    const profile = profiles.get(sellerId);

    if (!profile) {
        return undefined;
    }

    return {
        name: profile.name,
        imageUrl: profile.imageUrl,
    };
}

export function writeSellerPublicProfile(
    sellerId: string,
    input: {
        name?: string;
        imageUrl?: string;
        imageMode?: SellerImageMode;
    },
): SellerPublicProfile {
    const previous = profiles.get(sellerId);
    const imageMode = input.imageMode ?? "omit";
    const name = input.name?.trim() || previous?.name;
    let imageUrl = previous?.imageUrl;

    if (imageMode === "clear") {
        imageUrl = undefined;
    } else if (imageMode === "set") {
        imageUrl = isPersistableImageUrl(input.imageUrl) ? input.imageUrl : undefined;
    }

    const next: SellerPublicProfile = {
        name,
        imageUrl,
    };

    if (!next.name && !next.imageUrl) {
        profiles.delete(sellerId);
        return {};
    }

    profiles.set(sellerId, next);
    return { ...next };
}

export function applySellerPublicProfile(seller: Seller): Seller {
    const profile = readSellerPublicProfile(seller.id);

    if (!profile) {
        return seller;
    }

    return {
        ...seller,
        name: profile.name?.trim() || seller.name,
        imageUrl: isPersistableImageUrl(profile.imageUrl) ? profile.imageUrl : seller.imageUrl,
    };
}
