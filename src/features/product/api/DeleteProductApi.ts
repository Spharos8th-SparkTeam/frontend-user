"use server";

import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { issueProductInternalToken } from "@/features/media/api/ProductInternalToken";

const PRODUCT_API_TIMEOUT_MS = 60_000;
const PRODUCT_DELETE_PATH = "/api/v1/products";

export type DeleteProductResult =
    { ok: true; productUuid: string } | { ok: false; message: string; status?: number };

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

// 상품 삭제. product/product_list/product_media는 soft delete, wish·count는 hard delete.
export async function deleteProduct(productUuidInput: string): Promise<DeleteProductResult> {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        return { ok: false, message: "로그인이 필요해요.", status: 401 };
    }

    const productUuid = productUuidInput.trim();

    if (productUuid.length !== 36) {
        return { ok: false, message: "상품 정보가 올바르지 않아요." };
    }

    let internalToken: string;

    try {
        internalToken = await issueProductInternalToken(memberId);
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
        response = await fetch(`${readProductApiUrl()}${PRODUCT_DELETE_PATH}/${productUuid}`, {
            method: "DELETE",
            headers: {
                Accept: "application/json",
                "X-Member-UUID": memberId,
                "X-Internal-Token": internalToken,
            },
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
                ? "상품 삭제 권한이 없어요. 로그인을 확인해 주세요."
                : response.status === 404
                  ? "삭제할 상품을 찾지 못했어요."
                  : `상품 삭제에 실패했어요. (${response.status})`;

        return {
            ok: false,
            status: response.status,
            message: readErrorMessage(body, fallback),
        };
    }

    const deletedProductUuid =
        isRecord(body) && typeof body.productUuid === "string" ? body.productUuid.trim() : "";

    if (deletedProductUuid === "") {
        return { ok: false, message: "상품 삭제 응답 형식이 올바르지 않아요." };
    }

    return { ok: true, productUuid: deletedProductUuid };
}
