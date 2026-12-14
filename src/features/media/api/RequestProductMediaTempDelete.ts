import {
    readMediaTempDeletePath,
    type ProductMediaTempBulkDeletePayload,
    type ProductMediaTempBulkDeleteResult,
    type ProductMediaTempDeletePayload,
    type ProductMediaTempDeleteResult,
    validateMediaUuid,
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

function readDeletePayload(body: unknown): ProductMediaTempDeletePayload | undefined {
    if (!isRecord(body)) {
        return undefined;
    }

    const mediaUuid = validateMediaUuid(
        typeof body.mediaUuid === "string" ? body.mediaUuid : undefined,
    );

    if (!mediaUuid) {
        return undefined;
    }

    return { mediaUuid };
}

function readBulkDeletePayload(body: unknown): ProductMediaTempBulkDeletePayload | undefined {
    if (!isRecord(body)) {
        return undefined;
    }

    const mediaUuids = Array.isArray(body.mediaUuids)
        ? body.mediaUuids
              .map((item) => (typeof item === "string" ? validateMediaUuid(item) : undefined))
              .filter((item): item is string => item !== undefined)
        : [];

    const deletedCount =
        typeof body.deletedCount === "number" && Number.isFinite(body.deletedCount)
            ? body.deletedCount
            : mediaUuids.length;

    return {
        deletedCount,
        mediaUuids,
    };
}

async function requestMediaTempDelete(
    mediaUuid?: string,
): Promise<{ response: Response; body: unknown } | { error: string }> {
    try {
        const response = await fetch(readMediaTempDeletePath(mediaUuid), {
            method: "DELETE",
            credentials: "same-origin",
            headers: {
                Accept: "application/json",
            },
            cache: "no-store",
        });

        let body: unknown;

        try {
            body = await response.json();
        } catch {
            body = undefined;
        }

        return { response, body };
    } catch {
        return {
            error: "임시 미디어 삭제 요청에 실패했어요. 네트워크를 확인해 주세요.",
        };
    }
}

// 브라우저 → Next. 개별 미디어 제거 시 호출한다.
export async function requestProductMediaTempDelete(
    mediaUuid: string,
): Promise<ProductMediaTempDeleteResult> {
    const validated = validateMediaUuid(mediaUuid);

    if (!validated) {
        return { ok: false, status: 400, message: "미디어 UUID가 올바르지 않아요." };
    }

    const result = await requestMediaTempDelete(validated);

    if ("error" in result) {
        return { ok: false, message: result.error };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: readErrorMessage(
                result.body,
                result.response.status === 401
                    ? "로그인이 필요해요."
                    : "임시 미디어를 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.",
            ),
        };
    }

    const data = readDeletePayload(result.body);

    if (!data) {
        return { ok: false, message: "임시 미디어 삭제 응답 형식이 올바르지 않아요." };
    }

    return { ok: true, data };
}

// 브라우저 → Next. 판매 등록 화면 재진입·취소 시 본인 활성 TEMP를 비운다.
export async function requestProductMediaTempBulkDelete(): Promise<ProductMediaTempBulkDeleteResult> {
    const result = await requestMediaTempDelete();

    if ("error" in result) {
        return { ok: false, message: result.error };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: readErrorMessage(
                result.body,
                result.response.status === 401
                    ? "로그인이 필요해요."
                    : "이전 임시 미디어를 정리하지 못했어요. 잠시 후 다시 시도해 주세요.",
            ),
        };
    }

    const data = readBulkDeletePayload(result.body);

    if (!data) {
        return { ok: false, message: "임시 미디어 일괄 삭제 응답 형식이 올바르지 않아요." };
    }

    return { ok: true, data };
}
