// 설계 문서의 “형식 관련 정보”가 일부 가려져 있어, Presigned PUT에 필요한
// contentType·fileName·fileSize로 요청을 구성한다. 백엔드 명세가 확정되면 맞춘다.

export const MEDIA_UPLOAD_URL_PATH = "/api/media/upload-url";

export const MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS = 300;

// 상품·채팅 미디어 허용 형식(프로토타입 기준).
export const MEDIA_UPLOAD_CONTENT_TYPE_EXTENSION: Readonly<Record<string, string>> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
};

export const MEDIA_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;

export type MediaUploadUrlRequest = {
    contentType: string;
    fileName: string;
    fileSize: number;
};

export type MediaUploadUrlPayload = {
    uploadUrl: string;
    objectKey: string;
    contentType: string;
    expiresIn: number;
    uploadHeaders: {
        "Content-Type": string;
    };
};

export type MediaUploadUrlResult =
    { ok: true; data: MediaUploadUrlPayload } | { ok: false; message: string; status?: number };

export type MediaS3UploadInput = {
    uploadUrl: string;
    uploadHeaders: {
        "Content-Type": string;
    };
    file: Blob;
};

export type MediaS3UploadResult = { ok: true } | { ok: false; message: string; status?: number };

export function isAllowedMediaContentType(contentType: string): boolean {
    return Object.prototype.hasOwnProperty.call(
        MEDIA_UPLOAD_CONTENT_TYPE_EXTENSION,
        contentType.trim().toLowerCase(),
    );
}

export function readMediaExtensionForContentType(contentType: string): string | undefined {
    return MEDIA_UPLOAD_CONTENT_TYPE_EXTENSION[contentType.trim().toLowerCase()];
}

export function validateMediaUploadUrlRequest(
    value: unknown,
): { ok: true; data: MediaUploadUrlRequest } | { ok: false; message: string } {
    if (typeof value !== "object" || value === null) {
        return { ok: false, message: "업로드 요청 본문이 올바르지 않아요." };
    }

    const record = value as Record<string, unknown>;
    const contentType =
        typeof record.contentType === "string" ? record.contentType.trim().toLowerCase() : "";
    const fileName = typeof record.fileName === "string" ? record.fileName.trim() : "";
    const fileSize = typeof record.fileSize === "number" ? record.fileSize : Number.NaN;

    if (contentType === "") {
        return { ok: false, message: "파일 형식(contentType)이 필요해요." };
    }

    if (!isAllowedMediaContentType(contentType)) {
        return {
            ok: false,
            message: "png, jpg, jpeg, mp4, mov 파일만 업로드할 수 있어요.",
        };
    }

    if (fileName === "") {
        return { ok: false, message: "파일 이름(fileName)이 필요해요." };
    }

    if (!Number.isFinite(fileSize) || !Number.isInteger(fileSize) || fileSize <= 0) {
        return { ok: false, message: "파일 크기(fileSize)가 올바르지 않아요." };
    }

    if (fileSize > MEDIA_UPLOAD_MAX_BYTES) {
        return {
            ok: false,
            message: `파일은 최대 ${Math.floor(MEDIA_UPLOAD_MAX_BYTES / (1024 * 1024))}MB까지 올릴 수 있어요.`,
        };
    }

    return {
        ok: true,
        data: {
            contentType,
            fileName,
            fileSize,
        },
    };
}
