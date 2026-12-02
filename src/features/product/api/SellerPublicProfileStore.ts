import fs from "node:fs";
import path from "node:path";
import type { Seller } from "@/features/product/model/Seller";
import { resolveSellerId } from "@/features/product/model/Seller";

export type SellerPublicProfile = {
    name?: string;
    imageUrl?: string;
};

export type SellerImageMode = "omit" | "set" | "clear";

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "seller-public-profiles.json");

const profiles = new Map<string, SellerPublicProfile>();
let loaded = false;

function isPersistableImageUrl(value: string | undefined): value is string {
    return Boolean(
        value &&
            (value.startsWith("data:image/") ||
                value.startsWith("http://") ||
                value.startsWith("https://")),
    );
}

function ensureLoaded() {
    if (loaded) {
        return;
    }

    loaded = true;

    try {
        if (!fs.existsSync(DATA_FILE)) {
            return;
        }

        const raw = fs.readFileSync(DATA_FILE, "utf8");
        const parsed = JSON.parse(raw) as Record<string, SellerPublicProfile>;

        for (const [sellerId, profile] of Object.entries(parsed)) {
            if (!sellerId.trim()) {
                continue;
            }

            const name =
                typeof profile.name === "string" && profile.name.trim() !== ""
                    ? profile.name.trim()
                    : undefined;
            const imageUrl = isPersistableImageUrl(profile.imageUrl)
                ? profile.imageUrl
                : undefined;

            if (!name && !imageUrl) {
                continue;
            }

            profiles.set(sellerId, { name, imageUrl });
        }
    } catch {
        // 파일이 없거나 깨져 있으면 빈 저장소로 시작한다.
    }
}

function persistProfiles() {
    fs.mkdirSync(DATA_DIR, { recursive: true });

    const payload: Record<string, SellerPublicProfile> = {};

    for (const [sellerId, profile] of profiles.entries()) {
        payload[sellerId] = {
            name: profile.name,
            imageUrl: profile.imageUrl,
        };
    }

    fs.writeFileSync(DATA_FILE, `${JSON.stringify(payload, null, 4)}\n`, "utf8");
}

export function readSellerPublicProfile(sellerId: string): SellerPublicProfile | undefined {
    ensureLoaded();

    const key = resolveSellerId(sellerId.trim());
    const profile = profiles.get(key);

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
    ensureLoaded();

    const key = resolveSellerId(sellerId.trim());
    const previous = profiles.get(key);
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
        profiles.delete(key);
        persistProfiles();
        return {};
    }

    profiles.set(key, next);
    persistProfiles();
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
