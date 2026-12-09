"use server";

import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { issueProductInternalToken } from "@/features/media/api/ProductInternalToken";
import type { ProductCreateStatus } from "@/features/product/api/CreateProductApi";

const PRODUCT_API_TIMEOUT_MS = 60_000;
const PRODUCT_UPDATE_PATH = "/api/v1/products";

export type UpdateProductRequest = {
    productUuid: string;
    title: string;
    description: string;
    price: number;
    categoryUuid: string;
    status?: ProductCreateStatus;
    // SOLD 유지(상태만 변경)일 때는 생략. 그 외에는 TEMP mediaUuid 1~10개 필수.
    mediaUuids?: string[];
};

export type UpdateProductResult =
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

// 상품 수정. mediaUuids를 넘기면 TEMP → CONFIRMED(temp.confirm) + product_media 교체.
// backend-product develop은 mediaUuids를 무시하므로, 확정은 feature/45-productUpdateMediaConfirm
// 또는 feature/47-productMediaTempDelete 이상에서만 동작한다.
// 판매완료(SOLD) 유지(상태만 변경)일 때만 mediaUuids를 생략한다.
export async function updateProduct(input: UpdateProductRequest): Promise<UpdateProductResult> {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        return { ok: false, message: "로그인이 필요해요.", status: 401 };
    }

    const productUuid = input.productUuid.trim();
    const title = input.title.trim();
    const description = input.description.trim();
    const categoryUuid = input.categoryUuid.trim();
    const mediaUuids = (input.mediaUuids ?? [])
        .map((item) => item.trim())
        .filter((item) => item !== "");

    if (productUuid.length !== 36) {
        return { ok: false, message: "상품 정보가 올바르지 않아요." };
    }

    if (title === "") {
        return { ok: false, message: "상품제목을 입력해 주세요." };
    }

    if (description.length < 10) {
        return { ok: false, message: "상품 설명은 10자 이상 작성해 주세요." };
    }

    if (!Number.isFinite(input.price) || input.price < 0 || input.price > 1_000_000) {
        return { ok: false, message: "가격이 올바르지 않아요." };
    }

    if (categoryUuid.length !== 36) {
        return { ok: false, message: "국가 카테고리를 확인해 주세요." };
    }

    if (mediaUuids.length > 10) {
        return { ok: false, message: "미디어는 1~10개까지 올릴 수 있어요." };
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

    const bodyPayload: Record<string, unknown> = {
        title,
        description,
        price: input.price,
        categoryUuid,
        status: input.status,
    };

    if (mediaUuids.length > 0) {
        bodyPayload.mediaUuids = mediaUuids;
    }

    let response: Response;

    try {
        response = await fetch(`${readProductApiUrl()}${PRODUCT_UPDATE_PATH}/${productUuid}`, {
            method: "PUT",
            headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
                "X-Member-UUID": memberId,
                "X-Internal-Token": internalToken,
            },
            body: JSON.stringify(bodyPayload),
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
                ? "상품 수정 권한이 없어요. 로그인을 확인해 주세요."
                : response.status === 404
                  ? mediaUuids.length > 0
                      ? "확정할 임시 미디어를 찾지 못했어요. 수정 화면을 새로고침한 뒤 다시 저장해 주세요."
                      : "수정할 상품을 찾지 못했어요."
                  : `상품 수정에 실패했어요. (${response.status})`;

        return {
            ok: false,
            status: response.status,
            message: readErrorMessage(body, fallback),
        };
    }

    const updatedProductUuid =
        isRecord(body) && typeof body.productUuid === "string" ? body.productUuid.trim() : "";

    if (updatedProductUuid === "") {
        return { ok: false, message: "상품 수정 응답 형식이 올바르지 않아요." };
    }

    return { ok: true, productUuid: updatedProductUuid };
}
