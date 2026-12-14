import {
    MEDIA_TEMP_SAVE_PATH,
    type ProductMediaTempSavePayload,
    type ProductMediaTempSaveRequest,
    type ProductMediaTempSaveResult,
    validateProductMediaTempSaveRequest,
} from "@/features/media/model/MediaUpload";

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
        fileType: fileTypeRaw === "VIDEO" ? "VIDEO" : "IMAGE",
        fileName,
    };
}

// 브라우저 → Next. S3 PUT 성공 뒤에만 호출한다. Next가 상품 서비스 TEMP 저장을 대리한다.
export async function requestProductMediaTempSave(
    input: ProductMediaTempSaveRequest,
): Promise<ProductMediaTempSaveResult> {
    const validated = validateProductMediaTempSaveRequest(input);

    if (!validated.ok) {
        return { ok: false, message: validated.message };
    }

    let response: Response;

    try {
        response = await fetch(MEDIA_TEMP_SAVE_PATH, {
            method: "POST",
            credentials: "same-origin",
            headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
            },
            body: JSON.stringify(validated.data),
            cache: "no-store",
        });
    } catch {
        return {
            ok: false,
            message: "임시 미디어 저장 요청에 실패했어요. 네트워크를 확인해 주세요.",
        };
    }

    let body: unknown;

    try {
        body = await response.json();
    } catch {
        body = undefined;
    }

    if (!response.ok) {
        return {
            ok: false,
            status: response.status,
            message: readErrorMessage(
                body,
                response.status === 401
                    ? "로그인이 필요해요."
                    : "임시 미디어를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.",
            ),
        };
    }

    const data = readSavePayload(body);

    if (!data) {
        return { ok: false, message: "임시 미디어 저장 응답 형식이 올바르지 않아요." };
    }

    return { ok: true, data };
}
