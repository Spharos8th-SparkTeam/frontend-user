import { issueProductInternalToken } from "@/features/media/api/ProductInternalToken";
import {
    PRODUCT_MEDIA_TEMP_API_PATH,
    type ProductMediaFileType,
    type ProductMediaTempSavePayload,
    type ProductMediaTempSaveRequest,
    type ProductMediaTempSaveResult,
    validateProductMediaTempSaveRequest,
} from "@/features/media/model/MediaUpload";

const PRODUCT_API_TIMEOUT_MS = 60_000;

function readProductApiUrl(): string {
    const url = process.env.PRODUCT_API_URL?.trim().replace(/\/$/, "");

    if (!url) {
        throw new Error("PRODUCT_API_URL이 없습니다.");
    }

    return url;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function readErrorMessage(body: unknown, fallback: string): string {
    if (!isRecord(body)) {
        return fallback;
    }

    if (typeof body.message === "string" && body.message.trim() !== "") {
        return body.message.trim();
    }

    return fallback;
}

function readSavePayload(body: unknown): ProductMediaTempSavePayload | undefined {
    if (!isRecord(body)) {
        return undefined;
    }

    const mediaUuid = typeof body.mediaUuid === "string" ? body.mediaUuid.trim() : "";
    const mediaUrl = typeof body.mediaUrl === "string" ? body.mediaUrl.trim() : "";
    const fileTypeRaw = typeof body.fileType === "string" ? body.fileType.trim().toUpperCase() : "";
    const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";

    if (
        mediaUuid === "" ||
        mediaUrl === "" ||
        fileName === "" ||
        (fileTypeRaw !== "IMAGE" && fileTypeRaw !== "VIDEO")
    ) {
        return undefined;
    }

    return {
        mediaUuid,
        mediaUrl,
        fileType: fileTypeRaw as ProductMediaFileType,
        fileName,
    };
}

// 상품 서비스에 TEMP 메타만 저장한다. S3 PUT 성공 후에만 호출해야 한다.
export async function saveProductMediaTemp(params: {
    memberId: string;
    request: ProductMediaTempSaveRequest;
}): Promise<ProductMediaTempSaveResult> {
    const validated = validateProductMediaTempSaveRequest(params.request);

    if (!validated.ok) {
        return { ok: false, message: validated.message };
    }

    let internalToken: string;

    try {
        internalToken = await issueProductInternalToken(params.memberId);
    } catch (error) {
        return {
            ok: false,
            status: 503,
            message:
                error instanceof Error && error.message.trim() !== ""
                    ? error.message.trim()
                    : "내부 인증 토큰을 만들지 못했어요.",
        };
    }

    let response: Response;

    try {
        response = await fetch(`${readProductApiUrl()}${PRODUCT_MEDIA_TEMP_API_PATH}`, {
            method: "POST",
            headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
                "X-Member-UUID": params.memberId,
                "X-Internal-Token": internalToken,
            },
            body: JSON.stringify({
                fileType: validated.data.fileType,
                fileName: validated.data.fileName,
                fileSize: validated.data.fileSize,
            }),
            cache: "no-store",
            signal: AbortSignal.timeout(PRODUCT_API_TIMEOUT_MS),
        });
    } catch {
        return {
            ok: false,
            message: "상품 서비스에 연결하지 못했어요. PRODUCT_API_URL을 확인해 주세요.",
        };
    }

    let body: unknown;

    try {
        body = await response.json();
    } catch {
        body = undefined;
    }

    if (!response.ok) {
        const fallback =
            response.status === 401 || response.status === 403
                ? "미디어 저장 권한이 없어요. 로그인·내부 토큰을 확인해 주세요."
                : response.status === 404
                  ? "상품 서비스에 TEMP 미디어 API가 없어요. TEMP 저장·mediaUuids 상품 생성을 지원하는 backend-product를 먼저 배포해 주세요."
                  : `임시 미디어 저장에 실패했어요. (${response.status})`;

        return {
            ok: false,
            status: response.status,
            message: readErrorMessage(body, fallback),
        };
    }

    const data = readSavePayload(body);

    if (!data) {
        return { ok: false, message: "임시 미디어 저장 응답 형식이 올바르지 않아요." };
    }

    return { ok: true, data };
}
