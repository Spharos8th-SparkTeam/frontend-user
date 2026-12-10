import { createHash } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { ProductMediaFileType } from "@/features/media/model/MediaUpload";

const REUSE_GRANT_JWT_TYP = "product-media-reuse-grant";

// 수정 화면에서 저장까지 이어질 수 있게 여유를 둔다. 조회수 GET 없이 소유·키를 재확인한다.
export const PRODUCT_MEDIA_REUSE_GRANT_TTL_SECONDS = 2 * 60 * 60;

export type ProductMediaReuseGrantMedia = {
    fileName: string;
    fileSize: number;
    fileType: ProductMediaFileType;
};

export type ProductMediaReuseGrant = {
    memberId: string;
    productUuid: string;
    medias: ProductMediaReuseGrantMedia[];
    expiresAtMs: number;
};

function readGrantSecretKey(): Uint8Array {
    const value =
        process.env.AUTH_SECRET?.trim() ||
        process.env.JWT_SECRET_BASE64?.trim() ||
        "";

    if (!value) {
        throw new Error("AUTH_SECRET 또는 JWT_SECRET_BASE64가 없습니다.");
    }

    if (/^[A-Za-z0-9+/]+={0,2}$/.test(value) && value.length % 4 !== 1) {
        try {
            const decoded = Buffer.from(value, "base64");

            if (decoded.length >= 32) {
                return new Uint8Array(decoded);
            }
        } catch {
            // 평문 시크릿으로 폴백
        }
    }

    return new TextEncoder().encode(value);
}

function isProductMediaFileType(value: string): value is ProductMediaFileType {
    return value === "IMAGE" || value === "VIDEO";
}

// 수정 페이지 로드 시(이미 상세 조회한 뒤) 발급한다. 저장 때 상세 GET(조회수+)을 다시 치지 않는다.
export async function issueProductMediaReuseGrant(input: {
    memberId: string;
    productUuid: string;
    medias: ProductMediaReuseGrantMedia[];
}): Promise<string> {
    const memberId = input.memberId.trim();
    const productUuid = input.productUuid.trim();
    const medias = input.medias
        .map((item) => ({
            fileName: item.fileName.trim(),
            fileSize: item.fileSize,
            fileType: item.fileType,
        }))
        .filter(
            (item) =>
                item.fileName !== "" &&
                Number.isFinite(item.fileSize) &&
                Number.isInteger(item.fileSize) &&
                item.fileSize > 0 &&
                isProductMediaFileType(item.fileType),
        );

    if (memberId === "" || productUuid.length !== 36 || medias.length === 0) {
        throw new Error("미디어 재사용 grant를 만들 수 없어요.");
    }

    const expiresAtMs = Date.now() + PRODUCT_MEDIA_REUSE_GRANT_TTL_SECONDS * 1000;
    const fingerprint = createHash("sha256")
        .update(`${memberId}\n${productUuid}\n${medias.map((item) => item.fileName).join("|")}`)
        .digest("hex")
        .slice(0, 32);

    return new SignJWT({
        typ: REUSE_GRANT_JWT_TYP,
        memberId,
        productUuid,
        medias,
    })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime(Math.floor(expiresAtMs / 1000))
        .setJti(fingerprint)
        .sign(readGrantSecretKey());
}

export async function readProductMediaReuseGrant(
    token: string,
    expected: { memberId: string; productUuid: string },
): Promise<ProductMediaReuseGrant | undefined> {
    const raw = token.trim();

    if (raw === "") {
        return undefined;
    }

    try {
        const { payload } = await jwtVerify(raw, readGrantSecretKey(), {
            algorithms: ["HS256"],
        });

        if (payload.typ !== REUSE_GRANT_JWT_TYP) {
            return undefined;
        }

        const memberId = typeof payload.memberId === "string" ? payload.memberId.trim() : "";
        const productUuid =
            typeof payload.productUuid === "string" ? payload.productUuid.trim() : "";

        if (
            memberId === "" ||
            productUuid.length !== 36 ||
            memberId !== expected.memberId.trim() ||
            productUuid !== expected.productUuid.trim()
        ) {
            return undefined;
        }

        if (!Array.isArray(payload.medias)) {
            return undefined;
        }

        const medias: ProductMediaReuseGrantMedia[] = [];

        for (const item of payload.medias) {
            if (typeof item !== "object" || item === null) {
                continue;
            }

            const record = item as Record<string, unknown>;
            const fileName = typeof record.fileName === "string" ? record.fileName.trim() : "";
            const fileTypeRaw =
                typeof record.fileType === "string" ? record.fileType.trim().toUpperCase() : "";
            const fileSize =
                typeof record.fileSize === "number" ? record.fileSize : Number(record.fileSize);

            if (
                fileName === "" ||
                !isProductMediaFileType(fileTypeRaw) ||
                !Number.isFinite(fileSize) ||
                !Number.isInteger(fileSize) ||
                fileSize <= 0
            ) {
                continue;
            }

            medias.push({
                fileName,
                fileSize,
                fileType: fileTypeRaw,
            });
        }

        if (medias.length === 0) {
            return undefined;
        }

        return {
            memberId,
            productUuid,
            medias,
            expiresAtMs:
                typeof payload.exp === "number" ? payload.exp * 1000 : Number.POSITIVE_INFINITY,
        };
    } catch {
        return undefined;
    }
}
