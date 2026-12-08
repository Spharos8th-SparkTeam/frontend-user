"use server";

import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { issueProductInternalToken } from "@/features/media/api/ProductInternalToken";

const PRODUCT_API_TIMEOUT_MS = 60_000;
const PRODUCT_CREATE_PATH = "/api/v1/products";

export type ProductCreateStatus = "ON_SALE" | "RESERVED" | "SOLD";

export type CreateProductRequest = {
    title: string;
    description: string;
    price: number;
    categoryUuid: string;
    status?: ProductCreateStatus;
    mediaUuids: string[];
};

export type CreateProductResult =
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

// 상품 등록. mediaUuids는 S3 PUT + TEMP 저장이 끝난 뒤에만 전달한다.
// 별도 확정 API는 없고, 이 POST가 TEMP → product_media 확정(CONFIRMED)을 함께 처리한다.
// mediaUuids[0]이 대표 이미지(thumbnailed)가 되므로 호출 전에 사진 UUID를 맨 앞에 둔다.
export async function createProduct(input: CreateProductRequest): Promise<CreateProductResult> {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        return { ok: false, message: "로그인이 필요해요.", status: 401 };
    }

    const title = input.title.trim();
    const description = input.description.trim();
    const categoryUuid = input.categoryUuid.trim();
    const mediaUuids = input.mediaUuids.map((item) => item.trim()).filter((item) => item !== "");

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

    if (mediaUuids.length === 0 || mediaUuids.length > 10) {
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

    let response: Response;

    try {
        response = await fetch(`${readProductApiUrl()}${PRODUCT_CREATE_PATH}`, {
            method: "POST",
            headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
                "X-Member-UUID": memberId,
                "X-Internal-Token": internalToken,
            },
            body: JSON.stringify({
                title,
                description,
                price: input.price,
                categoryUuid,
                status: input.status ?? "ON_SALE",
                mediaUuids,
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
                ? "상품 등록 권한이 없어요. 로그인을 확인해 주세요."
                : response.status === 404
                  ? "상품 생성 API를 찾지 못했어요. mediaUuids를 받는 backend-product를 먼저 배포해 주세요."
                  : `상품 등록에 실패했어요. (${response.status})`;

        return {
            ok: false,
            status: response.status,
            message: readErrorMessage(body, fallback),
        };
    }

    const productUuid =
        isRecord(body) && typeof body.productUuid === "string" ? body.productUuid.trim() : "";

    if (productUuid === "") {
        return { ok: false, message: "상품 등록 응답 형식이 올바르지 않아요." };
    }

    return { ok: true, productUuid };
}
