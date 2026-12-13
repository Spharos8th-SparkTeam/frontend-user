"use server";

import {
    SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE,
    SHIPPING_ADDRESS_CREATE_RESULT_UNKNOWN_MESSAGE,
    SHIPPING_ADDRESS_LIMIT_EXCEEDED_MESSAGE,
    type ShippingAddressActionResult,
    type ShippingAddressAuthFailureReason,
} from "@/features/address/api/ShippingAddressResult";
import {
    DEFAULT_SHIPPING_COUNTRY,
    SHIPPING_ADDRESS_LIMIT,
    normalizeShippingCountry,
    sortShippingAddresses,
    type ShippingAddress,
    type ShippingAddressDraft,
} from "@/features/address/model/ShippingAddress";
import {
    clearAuthSession,
    readAuthAccessToken,
    readAuthMemberSession,
} from "@/features/auth/api/AuthSessionCookie";
import {
    isRecord,
    readUserApiUrl,
    readUuidString,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";

type ShippingAddressListResult = ShippingAddressActionResult<{ addresses: ShippingAddress[] }>;
type ShippingAddressItemResult = ShippingAddressActionResult<{ address: ShippingAddress }>;

async function requireAuthMember(): Promise<
    | { ok: true; memberId: string; authorization: string }
    | { ok: false; message: string; reason: ShippingAddressAuthFailureReason }
> {
    const session = await readAuthMemberSession();

    if (!session.ok) {
        if (session.reason === "expired") {
            await clearAuthSession();
            return {
                ok: false,
                reason: "expired",
                message: AUTH_SESSION_EXPIRED_MESSAGE,
            };
        }

        return {
            ok: false,
            reason: "unauthorized",
            message: SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE,
        };
    }

    const authorization = await readAuthAccessToken();

    if (!authorization) {
        return {
            ok: false,
            reason: "unauthorized",
            message: SHIPPING_ADDRESS_AUTH_REQUIRED_MESSAGE,
        };
    }

    return { ok: true, memberId: session.memberId, authorization };
}

function addressPath(userId: string, addressId?: string): string {
    const base = `/api/v1/users/${encodeURIComponent(userId)}/address`;

    return addressId ? `${base}/${encodeURIComponent(addressId)}` : base;
}

function toShippingAddress(value: unknown): ShippingAddress | undefined {
    if (!isRecord(value)) {
        return undefined;
    }

    const id = readUuidString(value.addressId);

    if (!id) {
        return undefined;
    }

    if (
        typeof value.recipientName !== "string" ||
        typeof value.phoneNumber !== "string" ||
        typeof value.addressLine !== "string" ||
        typeof value.city !== "string" ||
        typeof value.adminArea !== "string" ||
        typeof value.postcode !== "string" ||
        typeof value.country !== "string" ||
        typeof value.defaultAddress !== "boolean"
    ) {
        return undefined;
    }

    const addressDetail =
        typeof value.addressDetail === "string" ? value.addressDetail : "";

    return {
        id,
        recipientName: value.recipientName,
        phoneNumber: value.phoneNumber,
        addressLine: value.addressLine,
        addressDetail,
        city: value.city,
        adminArea: value.adminArea,
        postcode: value.postcode,
        country: normalizeShippingCountry(value.country) || DEFAULT_SHIPPING_COUNTRY,
        defaultAddress: value.defaultAddress,
    };
}

function toCreateBody(draft: ShippingAddressDraft) {
    const addressDetail = draft.addressDetail.trim();

    return {
        recipientName: draft.recipientName.trim(),
        phoneNumber: draft.phoneNumber.trim(),
        addressLine: draft.addressLine.trim(),
        ...(addressDetail !== "" ? { addressDetail } : {}),
        city: draft.city.trim(),
        adminArea: draft.adminArea.trim(),
        postcode: draft.postcode.trim(),
        country: normalizeShippingCountry(draft.country) || DEFAULT_SHIPPING_COUNTRY,
        defaultAddress: draft.defaultAddress,
    };
}

function toUpdateBody(draft: ShippingAddressDraft) {
    return {
        recipientName: draft.recipientName.trim(),
        phoneNumber: draft.phoneNumber.trim(),
        addressLine: draft.addressLine.trim(),
        // 빈 문자열이면 서버가 addressDetail을 null로 지운다.
        addressDetail: draft.addressDetail.trim(),
        city: draft.city.trim(),
        adminArea: draft.adminArea.trim(),
        postcode: draft.postcode.trim(),
        country: normalizeShippingCountry(draft.country) || DEFAULT_SHIPPING_COUNTRY,
        defaultAddress: draft.defaultAddress,
    };
}

async function requestAuthorized(
    path: string,
    authorization: string,
    init?: RequestInit,
): Promise<Response> {
    return requestUserApiResponse(path, {
        ...init,
        headers: {
            Authorization: authorization,
            ...init?.headers,
        },
    });
}

function isAddressLimitExceeded(status: number, detail: string | undefined, code?: number): boolean {
    if (code === 4016) {
        return true;
    }

    if (detail?.includes("최대 10") || detail?.includes(`최대 ${SHIPPING_ADDRESS_LIMIT}`)) {
        return true;
    }

    // 회원 서비스가 한도 초과를 409로 줄 때도 동일하게 안내한다.
    return status === 409 && Boolean(detail?.includes("배송지"));
}

async function readUserApiError(
    response: Response,
): Promise<{ message?: string; code?: number }> {
    try {
        const body: unknown = await response.json();

        if (!isRecord(body)) {
            return {};
        }

        const message =
            typeof body.message === "string" && body.message.trim() !== ""
                ? body.message.trim()
                : typeof body.detail === "string" && body.detail.trim() !== ""
                  ? body.detail.trim()
                  : typeof body.error === "string" && body.error.trim() !== ""
                    ? body.error.trim()
                    : undefined;

        return {
            message,
            code: typeof body.code === "number" ? body.code : undefined,
        };
    } catch {
        return {};
    }
}

async function toHttpFailure(
    response: Response,
    fallbackMessage: string,
): Promise<Extract<ShippingAddressActionResult, { ok: false }>> {
    const error = await readUserApiError(response);
    const detail = error.message;

    // 로컬 검증과 요청 사이에 토큰이 만료되면 회원 서비스가 401을 낸다.
    if (response.status === 401) {
        await clearAuthSession();

        return {
            ok: false,
            reason: "unauthorized",
            message: detail ?? AUTH_SESSION_EXPIRED_MESSAGE,
        };
    }

    if (isAddressLimitExceeded(response.status, detail, error.code)) {
        return {
            ok: false,
            reason: "limit_exceeded",
            message: detail ?? SHIPPING_ADDRESS_LIMIT_EXCEEDED_MESSAGE,
        };
    }

    return {
        ok: false,
        message: detail ?? fallbackMessage,
    };
}

function assertExpectedMember(
    authMemberId: string,
    expectedMemberId: string,
): Extract<ShippingAddressActionResult, { ok: false }> | undefined {
    const expected = expectedMemberId.trim();

    if (expected === "" || expected !== authMemberId) {
        return {
            ok: false,
            reason: "member_mismatch",
            message: "회원 정보가 바뀌어 요청을 처리하지 못했어요. 다시 시도해 주세요.",
        };
    }

    return undefined;
}

// GET /api/v1/users/{userId}/address
export async function listShippingAddresses(
    expectedMemberId: string,
): Promise<ShippingAddressListResult> {
    const auth = await requireAuthMember();

    if (!auth.ok) {
        return auth;
    }

    const memberMismatch = assertExpectedMember(auth.memberId, expectedMemberId);

    if (memberMismatch) {
        return memberMismatch;
    }

    try {
        // USER_API_URL 존재 여부만 먼저 확인한다.
        readUserApiUrl();
        const response = await requestAuthorized(addressPath(auth.memberId), auth.authorization);

        if (!response.ok) {
            return toHttpFailure(
                response,
                `배송지 목록을 불러오지 못했어요. (${response.status})`,
            );
        }

        const body: unknown = await response.json();

        if (!Array.isArray(body)) {
            return { ok: false, message: "배송지 목록 응답 형식이 다릅니다." };
        }

        const addresses = sortShippingAddresses(
            body
                .map((item) => toShippingAddress(item))
                .filter((item): item is ShippingAddress => item !== undefined),
        );

        return { ok: true, data: { addresses } };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "배송지 목록을 불러오지 못했어요.",
        };
    }
}

// POST /api/v1/users/{userId}/address
export async function createShippingAddress(
    draft: ShippingAddressDraft,
    expectedMemberId: string,
): Promise<ShippingAddressItemResult> {
    const auth = await requireAuthMember();

    if (!auth.ok) {
        return auth;
    }

    const memberMismatch = assertExpectedMember(auth.memberId, expectedMemberId);

    if (memberMismatch) {
        return memberMismatch;
    }

    try {
        readUserApiUrl();
        const response = await requestAuthorized(addressPath(auth.memberId), auth.authorization, {
            method: "POST",
            body: JSON.stringify(toCreateBody(draft)),
        });

        if (!response.ok) {
            return toHttpFailure(
                response,
                `배송지를 등록하지 못했어요. (${response.status})`,
            );
        }

        const body: unknown = await response.json();
        const address = toShippingAddress(body);

        // HTTP는 성공인데 본문을 못 읽으면 서버에는 이미 저장됐을 수 있다.
        if (!address) {
            return {
                ok: false,
                reason: "result_unknown",
                message: SHIPPING_ADDRESS_CREATE_RESULT_UNKNOWN_MESSAGE,
            };
        }

        return { ok: true, data: { address } };
    } catch {
        // 응답 전에 끊기면 등록 여부를 알 수 없어 재제출을 막는다.
        return {
            ok: false,
            reason: "result_unknown",
            message: SHIPPING_ADDRESS_CREATE_RESULT_UNKNOWN_MESSAGE,
        };
    }
}

// PATCH /api/v1/users/{userId}/address/{addressId}
export async function updateShippingAddress(
    addressId: string,
    draft: ShippingAddressDraft,
    expectedMemberId: string,
): Promise<ShippingAddressItemResult> {
    const auth = await requireAuthMember();

    if (!auth.ok) {
        return auth;
    }

    const memberMismatch = assertExpectedMember(auth.memberId, expectedMemberId);

    if (memberMismatch) {
        return memberMismatch;
    }

    const trimmedId = addressId.trim();

    if (trimmedId === "") {
        return { ok: false, message: "배송지 정보가 올바르지 않아요." };
    }

    try {
        readUserApiUrl();
        const response = await requestAuthorized(
            addressPath(auth.memberId, trimmedId),
            auth.authorization,
            {
                method: "PATCH",
                body: JSON.stringify(toUpdateBody(draft)),
            },
        );

        if (!response.ok) {
            return toHttpFailure(
                response,
                `배송지를 수정하지 못했어요. (${response.status})`,
            );
        }

        const body: unknown = await response.json();
        const address = toShippingAddress(body);

        if (!address) {
            return { ok: false, message: "배송지 수정 응답 형식이 다릅니다." };
        }

        return { ok: true, data: { address } };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error ? error.message : "배송지를 수정하지 못했어요.",
        };
    }
}

// DELETE /api/v1/users/{userId}/address/{addressId}
export async function deleteShippingAddress(
    addressId: string,
    expectedMemberId: string,
): Promise<ShippingAddressActionResult> {
    const auth = await requireAuthMember();

    if (!auth.ok) {
        return auth;
    }

    const memberMismatch = assertExpectedMember(auth.memberId, expectedMemberId);

    if (memberMismatch) {
        return memberMismatch;
    }

    const trimmedId = addressId.trim();

    if (trimmedId === "") {
        return { ok: false, message: "배송지 정보가 올바르지 않아요." };
    }

    try {
        readUserApiUrl();
        const response = await requestAuthorized(
            addressPath(auth.memberId, trimmedId),
            auth.authorization,
            { method: "DELETE" },
        );

        if (!response.ok) {
            return toHttpFailure(
                response,
                `배송지를 삭제하지 못했어요. (${response.status})`,
            );
        }

        return { ok: true };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error ? error.message : "배송지를 삭제하지 못했어요.",
        };
    }
}
