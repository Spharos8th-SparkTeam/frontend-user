// 설계 문서의 “형식 관련 정보”가 일부 가려져 있어, Presigned PUT에 필요한
// contentType·fileName·fileSize로 요청을 구성한다. 백엔드 명세가 확정되면 맞춘다.

export const MEDIA_UPLOAD_URL_PATH = "/api/media/upload-url";

export const MEDIA_TEMP_SAVE_PATH = "/api/media/temp";

export const PRODUCT_MEDIA_TEMP_API_PATH = "/api/v1/products/media/temp";

// 회원별 활성 TEMP만 soft delete한다. 다른 회원 TEMP와 섞이지 않게 정리한다.
export function readMediaTempDeletePath(mediaUuid?: string): string {
    const trimmed = mediaUuid?.trim() ?? "";

    return trimmed === "" ? MEDIA_TEMP_SAVE_PATH : `${MEDIA_TEMP_SAVE_PATH}/${encodeURIComponent(trimmed)}`;
}

export function readProductMediaTempDeleteApiPath(mediaUuid?: string): string {
    const trimmed = mediaUuid?.trim() ?? "";

    return trimmed === ""
        ? PRODUCT_MEDIA_TEMP_API_PATH
        : `${PRODUCT_MEDIA_TEMP_API_PATH}/${encodeURIComponent(trimmed)}`;
}

export const MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS = 300;

// PUT URL(5분)보다 길게 두어, 만료 직후 끝난 업로드·지연된 TEMP 재시도도 허용한다.
export const MEDIA_UPLOAD_GRANT_GRACE_SECONDS = 600;

export const MEDIA_UPLOAD_GRANT_TTL_SECONDS =
    MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS + MEDIA_UPLOAD_GRANT_GRACE_SECONDS;

export type ProductMediaFileType = "IMAGE" | "VIDEO";

// 상품·채팅 미디어 허용 형식(프로토타입 기준).
export const MEDIA_UPLOAD_CONTENT_TYPE_EXTENSION: Readonly<Record<string, string>> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
};

export const MEDIA_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;

export const MEDIA_UPLOAD_PURPOSE = {
    PRODUCT: "product",
    CHAT: "chat",
    PROFILE: "profile",
} as const;

export type MediaUploadPurpose =
    (typeof MEDIA_UPLOAD_PURPOSE)[keyof typeof MEDIA_UPLOAD_PURPOSE];

export type MediaUploadUrlRequest = {
    contentType: string;
    fileName: string;
    fileSize: number;
    // object key 접두사 구분. 기본 product, 채팅은 chat, 프로필은 profile
    purpose?: MediaUploadPurpose;
};

export type MediaUploadUrlPayload = {
    uploadUrl: string;
    objectKey: string;
    contentType: string;
    expiresIn: number;
    // 인스턴스 간 공유용 서명 grant. TEMP 저장 요청에 그대로 보낸다.
    uploadGrant: string;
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

export type ProductMediaTempSaveRequest = {
    fileType: ProductMediaFileType;
    // 상품 서비스 fileName = S3 object key
    fileName: string;
    fileSize: number;
    uploadGrant: string;
};

export type ProductMediaTempSavePayload = {
    mediaUuid: string;
    mediaUrl: string;
    fileType: ProductMediaFileType;
    fileName: string;
};

export type ProductMediaTempSaveResult =
    | { ok: true; data: ProductMediaTempSavePayload }
    | { ok: false; message: string; status?: number };

export type ProductMediaTempDeletePayload = {
    mediaUuid: string;
};

export type ProductMediaTempBulkDeletePayload = {
    deletedCount: number;
    mediaUuids: string[];
};

export type ProductMediaTempDeleteResult =
    | { ok: true; data: ProductMediaTempDeletePayload }
    | { ok: false; message: string; status?: number };

export type ProductMediaTempBulkDeleteResult =
    | { ok: true; data: ProductMediaTempBulkDeletePayload }
    | { ok: false; message: string; status?: number };

export function validateMediaUuid(value: string | undefined): string | undefined {
    const trimmed = value?.trim() ?? "";

    if (trimmed === "") {
        return undefined;
    }

    if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            trimmed,
        )
    ) {
        return undefined;
    }

    return trimmed;
}

export function readProductMediaFileType(contentType: string): ProductMediaFileType | undefined {
    const normalized = contentType.trim().toLowerCase();

    if (normalized.startsWith("image/")) {
        return "IMAGE";
    }

    if (normalized.startsWith("video/")) {
        return "VIDEO";
    }

    return undefined;
}

export function validateProductMediaTempSaveRequest(
    value: unknown,
): { ok: true; data: ProductMediaTempSaveRequest } | { ok: false; message: string } {
    if (typeof value !== "object" || value === null) {
        return { ok: false, message: "임시 미디어 저장 요청 본문이 올바르지 않아요." };
    }

    const record = value as Record<string, unknown>;
    const fileTypeRaw =
        typeof record.fileType === "string" ? record.fileType.trim().toUpperCase() : "";
    const fileName = typeof record.fileName === "string" ? record.fileName.trim() : "";
    const fileSize = typeof record.fileSize === "number" ? record.fileSize : Number.NaN;
    const uploadGrant = typeof record.uploadGrant === "string" ? record.uploadGrant.trim() : "";

    if (fileTypeRaw !== "IMAGE" && fileTypeRaw !== "VIDEO") {
        return { ok: false, message: "fileType은 IMAGE 또는 VIDEO여야 해요." };
    }

    if (fileName === "" || fileName.length > 255) {
        return { ok: false, message: "fileName(S3 object key)이 올바르지 않아요." };
    }

    const extension = fileName.includes(".")
        ? fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase()
        : "";

    if (fileTypeRaw === "IMAGE" && !["png", "jpg", "jpeg"].includes(extension)) {
        return { ok: false, message: "IMAGE는 png, jpg, jpeg 확장자만 가능해요." };
    }

    if (fileTypeRaw === "VIDEO" && !["mp4", "mov"].includes(extension)) {
        return { ok: false, message: "VIDEO는 mp4, mov 확장자만 가능해요." };
    }

    if (!Number.isFinite(fileSize) || !Number.isInteger(fileSize) || fileSize <= 0) {
        return { ok: false, message: "fileSize가 올바르지 않아요." };
    }

    if (fileSize > MEDIA_UPLOAD_MAX_BYTES) {
        return {
            ok: false,
            message: `파일은 최대 ${Math.floor(MEDIA_UPLOAD_MAX_BYTES / (1024 * 1024))}MB까지 올릴 수 있어요.`,
        };
    }

    if (uploadGrant === "") {
        return { ok: false, message: "uploadGrant가 필요해요. 업로드 URL을 다시 발급해 주세요." };
    }

    return {
        ok: true,
        data: {
            fileType: fileTypeRaw,
            fileName,
            fileSize,
            uploadGrant,
        },
    };
}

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

    const purposeRaw =
        typeof record.purpose === "string" ? record.purpose.trim().toLowerCase() : "";
    let purpose: MediaUploadPurpose = MEDIA_UPLOAD_PURPOSE.PRODUCT;

    if (purposeRaw !== "") {
        if (
            purposeRaw !== MEDIA_UPLOAD_PURPOSE.PRODUCT &&
            purposeRaw !== MEDIA_UPLOAD_PURPOSE.CHAT &&
            purposeRaw !== MEDIA_UPLOAD_PURPOSE.PROFILE
        ) {
            return { ok: false, message: "purpose는 product, chat 또는 profile이어야 해요." };
        }

        purpose = purposeRaw;
    }

    if (purpose === MEDIA_UPLOAD_PURPOSE.PROFILE && !contentType.startsWith("image/")) {
        return { ok: false, message: "프로필 사진은 png, jpg, jpeg만 올릴 수 있어요." };
    }

    return {
        ok: true,
        data: {
            contentType,
            fileName,
            fileSize,
            purpose,
        },
    };
}
