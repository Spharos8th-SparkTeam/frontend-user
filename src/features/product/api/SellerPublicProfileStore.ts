import fs from "node:fs";
import path from "node:path";
import { readProfileObjectKey } from "@/features/mypage/api/CreateProfileImageReadUrl";
import type { Seller } from "@/features/product/model/Seller";
import { resolveSellerId } from "@/features/product/model/Seller";

export type SellerPublicProfile = {
    name?: string;
    imageUrl?: string;
};

export type SellerImageMode = "omit" | "set" | "clear";

const DATA_DIR = path.join(process.cwd(), "data");
const SELLER_PROFILE_DIR = path.join(DATA_DIR, "seller-public-profiles");
const LOCK_STALE_MS = 10_000;
const LOCK_RETRY_LIMIT = 50;
const LOCK_RETRY_WAIT_MS = 20;

function isPersistableImageUrl(value: string | undefined): value is string {
    return Boolean(
        value &&
            (value.startsWith("data:image/") ||
                value.startsWith("http://") ||
                value.startsWith("https://") ||
                Boolean(readProfileObjectKey(value))),
    );
}

function sellerProfileFilePath(sellerId: string): string {
    // 판매자별 파일로 분리해 다른 회원 저장이 서로 덮어쓰지 않게 한다.
    return path.join(SELLER_PROFILE_DIR, `${encodeURIComponent(sellerId)}.json`);
}

function sellerProfileLockPath(sellerId: string): string {
    return `${sellerProfileFilePath(sellerId)}.lock`;
}

function waitSync(ms: number) {
    const end = Date.now() + ms;

    while (Date.now() < end) {
        // 판매자별 잠금 대기. 이벤트 루프를 짧게 점유한다.
    }
}

function acquireSellerProfileLock(sellerId: string): number {
    fs.mkdirSync(SELLER_PROFILE_DIR, { recursive: true });

    const lockPath = sellerProfileLockPath(sellerId);

    for (let attempt = 0; attempt < LOCK_RETRY_LIMIT; attempt += 1) {
        try {
            return fs.openSync(lockPath, "wx");
        } catch (error) {
            const code = (error as NodeJS.ErrnoException).code;

            if (code !== "EEXIST") {
                throw error;
            }

            try {
                const ageMs = Date.now() - fs.statSync(lockPath).mtimeMs;

                // 비정상 종료로 남은 잠금은 제거하고 다시 잡는다.
                if (ageMs > LOCK_STALE_MS) {
                    fs.unlinkSync(lockPath);
                    continue;
                }
            } catch {
                // 잠금 파일이 사라졌으면 다음 시도에서 잡는다.
            }

            waitSync(LOCK_RETRY_WAIT_MS);
        }
    }

    throw new Error("상점 프로필 저장 대기 시간이 초과되었습니다.");
}

function releaseSellerProfileLock(sellerId: string, lockFd: number) {
    try {
        fs.closeSync(lockFd);
    } catch {
        // 이미 닫힌 경우 무시한다.
    }

    try {
        fs.unlinkSync(sellerProfileLockPath(sellerId));
    } catch {
        // 잠금 파일이 없으면 무시한다.
    }
}

function withSellerProfileLock<T>(sellerId: string, run: () => T): T {
    const lockFd = acquireSellerProfileLock(sellerId);

    try {
        return run();
    } finally {
        releaseSellerProfileLock(sellerId, lockFd);
    }
}

function readSellerProfileFile(sellerId: string): SellerPublicProfile | undefined {
    const filePath = sellerProfileFilePath(sellerId);

    try {
        if (!fs.existsSync(filePath)) {
            return undefined;
        }

        const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as SellerPublicProfile;
        const name =
            typeof parsed.name === "string" && parsed.name.trim() !== ""
                ? parsed.name.trim()
                : undefined;
        const imageUrl = isPersistableImageUrl(parsed.imageUrl) ? parsed.imageUrl : undefined;

        if (!name && !imageUrl) {
            return undefined;
        }

        return { name, imageUrl };
    } catch {
        return undefined;
    }
}

function writeSellerProfileFileAtomic(
    sellerId: string,
    profile: SellerPublicProfile | undefined,
): void {
    fs.mkdirSync(SELLER_PROFILE_DIR, { recursive: true });

    const filePath = sellerProfileFilePath(sellerId);

    if (!profile || (!profile.name && !profile.imageUrl)) {
        try {
            fs.unlinkSync(filePath);
        } catch {
            // 파일이 없으면 무시한다.
        }
        return;
    }

    const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

    fs.writeFileSync(tempPath, `${JSON.stringify(profile, null, 4)}\n`, "utf8");
    fs.renameSync(tempPath, filePath);
}

export function readSellerPublicProfile(sellerId: string): SellerPublicProfile | undefined {
    const key = resolveSellerId(sellerId.trim());

    if (!key) {
        return undefined;
    }

    // 프로세스 간 공유를 위해 매번 판매자 파일에서 읽는다.
    return readSellerProfileFile(key);
}

export function writeSellerPublicProfile(
    sellerId: string,
    input: {
        name?: string;
        imageUrl?: string;
        imageMode?: SellerImageMode;
    },
): SellerPublicProfile {
    const key = resolveSellerId(sellerId.trim());

    if (!key) {
        throw new Error("판매자 정보가 올바르지 않습니다.");
    }

    // 읽기·병합·쓰기를 판매자별 잠금 안에서 한 번에 처리한다.
    return withSellerProfileLock(key, () => {
        const previous = readSellerProfileFile(key);
        const imageMode = input.imageMode ?? "omit";
        const name = input.name?.trim() || previous?.name;
        let imageUrl = previous?.imageUrl;

        if (imageMode === "clear") {
            imageUrl = undefined;
        } else if (imageMode === "set") {
            imageUrl = isPersistableImageUrl(input.imageUrl) ? input.imageUrl : undefined;
        }

        const next: SellerPublicProfile | undefined =
            !name && !imageUrl
                ? undefined
                : {
                      name,
                      imageUrl,
                  };

        // 영속 저장에 성공한 뒤에만 결과를 반환한다. 실패 시 예외로 기존 공개 상태를 유지한다.
        writeSellerProfileFileAtomic(key, next);

        return next ? { ...next } : {};
    });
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
