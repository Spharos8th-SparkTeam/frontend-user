import { issueProductInternalToken } from "@/features/media/api/ProductInternalToken";
import {
    readProductMediaTempDeleteApiPath,
    type ProductMediaTempBulkDeletePayload,
    type ProductMediaTempBulkDeleteResult,
    type ProductMediaTempDeletePayload,
    type ProductMediaTempDeleteResult,
    validateMediaUuid,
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

async function deleteProductMediaTempRequest(params: {
    memberId: string;
    mediaUuid?: string;
}): Promise<{ response: Response; body: unknown } | { error: string; status?: number }> {
    let internalToken: string;

    try {
        internalToken = await issueProductInternalToken(params.memberId);
    } catch (error) {
        return {
            status: 503,
            error:
                error instanceof Error && error.message.trim() !== ""
                    ? error.message.trim()
                    : "내부 인증 토큰을 만들지 못했어요.",
        };
    }

    try {
        const response = await fetch(
            `${readProductApiUrl()}${readProductMediaTempDeleteApiPath(params.mediaUuid)}`,
            {
                method: "DELETE",
                headers: {
                    Accept: "application/json",
                    "X-Member-UUID": params.memberId,
                    "X-Internal-Token": internalToken,
                },
                cache: "no-store",
                signal: AbortSignal.timeout(PRODUCT_API_TIMEOUT_MS),
            },
        );

        let body: unknown;

        try {
            body = await response.json();
        } catch {
            body = undefined;
        }

        return { response, body };
    } catch {
        return {
            error: "상품 서비스에 연결하지 못했어요. PRODUCT_API_URL을 확인해 주세요.",
        };
    }
}

function mapDeleteHttpFailure(status: number, body: unknown, fallback: string): string {
    if (status === 401 || status === 403) {
        return readErrorMessage(
            body,
            "미디어 삭제 권한이 없어요. 로그인·내부 토큰을 확인해 주세요.",
        );
    }

    if (status === 404) {
        return readErrorMessage(
            body,
            "삭제할 임시 미디어를 찾지 못했어요. 이미 삭제됐거나 권한이 없을 수 있어요.",
        );
    }

    return readErrorMessage(body, fallback);
}

// 개별 사진·동영상 제거. 본인 활성 TEMP만 soft delete한다.
export async function deleteProductMediaTemp(params: {
    memberId: string;
    mediaUuid: string;
}): Promise<ProductMediaTempDeleteResult> {
    const mediaUuid = validateMediaUuid(params.mediaUuid);

    if (!mediaUuid) {
        return { ok: false, status: 400, message: "미디어 UUID가 올바르지 않아요." };
    }

    const result = await deleteProductMediaTempRequest({
        memberId: params.memberId,
        mediaUuid,
    });

    if ("error" in result) {
        return { ok: false, status: result.status, message: result.error };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: mapDeleteHttpFailure(
                result.response.status,
                result.body,
                `임시 미디어 삭제에 실패했어요. (${result.response.status})`,
            ),
        };
    }

    const data = readDeletePayload(result.body);

    if (!data) {
        return { ok: false, message: "임시 미디어 삭제 응답 형식이 올바르지 않아요." };
    }

    return { ok: true, data };
}

// 판매 등록 취소·재진입 시 본인 활성 TEMP를 모두 soft delete한다. 대상이 없어도 성공이다.
export async function deleteAllProductMediaTemps(params: {
    memberId: string;
}): Promise<ProductMediaTempBulkDeleteResult> {
    const result = await deleteProductMediaTempRequest({
        memberId: params.memberId,
    });

    if ("error" in result) {
        return { ok: false, status: result.status, message: result.error };
    }

    if (!result.response.ok) {
        return {
            ok: false,
            status: result.response.status,
            message: mapDeleteHttpFailure(
                result.response.status,
                result.body,
                `임시 미디어 일괄 삭제에 실패했어요. (${result.response.status})`,
            ),
        };
    }

    const data = readBulkDeletePayload(result.body);

    if (!data) {
        return { ok: false, message: "임시 미디어 일괄 삭제 응답 형식이 올바르지 않아요." };
    }

    return { ok: true, data };
}
