import { createHash } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import {
    MEDIA_UPLOAD_GRANT_TTL_SECONDS,
    MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS,
    type ProductMediaTempSavePayload,
} from "@/features/media/model/MediaUpload";

// 인스턴스 메모리 Map 대신 서명 토큰·HttpOnly 쿠키로 공유한다.
// uploadGrant는 클라이언트가 TEMP 요청에 다시 보내고, 완료 결과는 쿠키로 멱등 재시도한다.

export type MediaUploadGrant = {
    memberId: string;
    objectKey: string;
    contentType: string;
    fileSize: number;
    expiresAtMs: number;
};

const GRANT_JWT_TYP = "media-upload-grant";
const COMPLETION_JWT_TYP = "media-temp-completion";
const COMPLETION_COOKIE_PREFIX = "respark-mt-";

function readGrantSecretKey(): Uint8Array {
    const value =
        process.env.AUTH_SECRET?.trim() ||
        process.env.JWT_SECRET_BASE64?.trim() ||
        "";

    if (!value) {
        throw new Error("AUTH_SECRET 또는 JWT_SECRET_BASE64가 없습니다.");
    }

    // AUTH_SECRET은 임의 문자열, JWT_SECRET_BASE64는 Base64일 수 있다.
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

export async function issueMediaUploadGrantToken(input: {
    memberId: string;
    objectKey: string;
    contentType: string;
    fileSize: number;
}): Promise<{ token: string; grant: MediaUploadGrant }> {
    const nowMs = Date.now();
    const expiresAtMs = nowMs + MEDIA_UPLOAD_GRANT_TTL_SECONDS * 1000;
    const grant: MediaUploadGrant = {
        memberId: input.memberId.trim(),
        objectKey: input.objectKey.trim(),
        contentType: input.contentType.trim().toLowerCase(),
        fileSize: input.fileSize,
        expiresAtMs,
    };

    const token = await new SignJWT({
        typ: GRANT_JWT_TYP,
        memberId: grant.memberId,
        objectKey: grant.objectKey,
        contentType: grant.contentType,
        fileSize: grant.fileSize,
        // PUT URL 만료 시각(참고). grant 자체는 더 길게 산다.
        uploadExpiresAtMs: nowMs + MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS * 1000,
    })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime(Math.floor(expiresAtMs / 1000))
        .setJti(createHash("sha256").update(grant.objectKey).digest("hex").slice(0, 32))
        .sign(readGrantSecretKey());

    return { token, grant };
}

export async function readMediaUploadGrantFromToken(
    uploadGrant: string,
    expected: { memberId: string; objectKey: string },
): Promise<MediaUploadGrant | undefined> {
    const token = uploadGrant.trim();

    if (token === "") {
        return undefined;
    }

    try {
        const { payload } = await jwtVerify(token, readGrantSecretKey(), {
            algorithms: ["HS256"],
        });

        if (payload.typ !== GRANT_JWT_TYP) {
            return undefined;
        }

        const memberId = typeof payload.memberId === "string" ? payload.memberId.trim() : "";
        const objectKey = typeof payload.objectKey === "string" ? payload.objectKey.trim() : "";
        const contentType =
            typeof payload.contentType === "string" ? payload.contentType.trim().toLowerCase() : "";
        const fileSize = typeof payload.fileSize === "number" ? payload.fileSize : Number.NaN;
        const expiresAtMs =
            typeof payload.exp === "number" ? payload.exp * 1000 : Number.NaN;

        if (
            memberId === "" ||
            objectKey === "" ||
            contentType === "" ||
            !Number.isFinite(fileSize) ||
            !Number.isInteger(fileSize) ||
            fileSize <= 0 ||
            !Number.isFinite(expiresAtMs)
        ) {
            return undefined;
        }

        if (memberId !== expected.memberId.trim() || objectKey !== expected.objectKey.trim()) {
            return undefined;
        }

        if (expiresAtMs <= Date.now()) {
            return undefined;
        }

        return {
            memberId,
            objectKey,
            contentType,
            fileSize,
            expiresAtMs,
        };
    } catch {
        return undefined;
    }
}

function completionCookieName(memberId: string, objectKey: string): string {
    const digest = createHash("sha256")
        .update(`${memberId.trim()}\n${objectKey.trim()}`)
        .digest("hex")
        .slice(0, 32);

    return `${COMPLETION_COOKIE_PREFIX}${digest}`;
}

export async function readMediaTempCompletion(params: {
    memberId: string;
    objectKey: string;
}): Promise<ProductMediaTempSavePayload | undefined> {
    const jar = await cookies();
    const raw = jar.get(completionCookieName(params.memberId, params.objectKey))?.value?.trim();

    if (!raw) {
        return undefined;
    }

    try {
        const { payload } = await jwtVerify(raw, readGrantSecretKey(), {
            algorithms: ["HS256"],
        });

        if (payload.typ !== COMPLETION_JWT_TYP) {
            return undefined;
        }

        const memberId = typeof payload.memberId === "string" ? payload.memberId.trim() : "";
        const mediaUuid = typeof payload.mediaUuid === "string" ? payload.mediaUuid.trim() : "";
        const mediaUrl = typeof payload.mediaUrl === "string" ? payload.mediaUrl.trim() : "";
        const fileName = typeof payload.fileName === "string" ? payload.fileName.trim() : "";
        const fileTypeRaw =
            typeof payload.fileType === "string" ? payload.fileType.trim().toUpperCase() : "";

        if (
            memberId !== params.memberId.trim() ||
            fileName !== params.objectKey.trim() ||
            mediaUuid === "" ||
            mediaUrl === "" ||
            (fileTypeRaw !== "IMAGE" && fileTypeRaw !== "VIDEO")
        ) {
            return undefined;
        }

        return {
            mediaUuid,
            mediaUrl,
            fileType: fileTypeRaw === "VIDEO" ? "VIDEO" : "IMAGE",
            fileName,
        };
    } catch {
        return undefined;
    }
}

export async function saveMediaTempCompletion(params: {
    memberId: string;
    payload: ProductMediaTempSavePayload;
    maxAgeSeconds: number;
}): Promise<void> {
    const maxAgeSeconds = Math.max(1, Math.floor(params.maxAgeSeconds));
    const token = await new SignJWT({
        typ: COMPLETION_JWT_TYP,
        memberId: params.memberId.trim(),
        mediaUuid: params.payload.mediaUuid,
        mediaUrl: params.payload.mediaUrl,
        fileType: params.payload.fileType,
        fileName: params.payload.fileName,
    })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime(`${maxAgeSeconds}s`)
        .sign(readGrantSecretKey());

    const jar = await cookies();

    jar.set(completionCookieName(params.memberId, params.payload.fileName), token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: maxAgeSeconds,
    });
}

// JWT grant는 폐기 목록이 없다. 실패 시 S3 객체 삭제로 후속 TEMP를 막는다.
export function discardMediaUploadGrant(_objectKey: string): void {
    // no-op: 공유 토큰 방식
}

export function consumeMediaUploadGrant(_objectKey: string): void {
    // no-op: 완료 쿠키가 재시도를 담당한다.
}
