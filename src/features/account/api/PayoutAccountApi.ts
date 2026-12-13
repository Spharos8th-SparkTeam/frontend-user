"use server";

import {
    PAYOUT_ACCOUNT_AUTH_REQUIRED_MESSAGE,
    type PayoutAccountActionResult,
    type PayoutAccountAuthFailureReason,
} from "@/features/account/api/PayoutAccountResult";
import type {
    BankAccount,
    PayoutOnboardingPurpose,
    PayoutRegistrationStatus,
    PayoutVerificationStatus,
} from "@/features/account/model/BankAccount";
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

type PayoutAccountListResult = PayoutAccountActionResult<{ accounts: BankAccount[] }>;
type PayoutAccountItemResult = PayoutAccountActionResult<{ account: BankAccount }>;
type PayoutStatusResult = PayoutAccountActionResult<{
    registrationStatus: PayoutRegistrationStatus;
}>;
type PayoutOnboardingLinkResult = PayoutAccountActionResult<{
    url: string;
    expiresAt?: string;
    purpose: PayoutOnboardingPurpose;
    linkType?: string;
}>;

async function requireAuthMember(): Promise<
    | { ok: true; memberId: string; authorization: string }
    | { ok: false; message: string; reason: PayoutAccountAuthFailureReason }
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
            message: PAYOUT_ACCOUNT_AUTH_REQUIRED_MESSAGE,
        };
    }

    const authorization = await readAuthAccessToken();

    if (!authorization) {
        return {
            ok: false,
            reason: "unauthorized",
            message: PAYOUT_ACCOUNT_AUTH_REQUIRED_MESSAGE,
        };
    }

    return { ok: true, memberId: session.memberId, authorization };
}

function assertExpectedMember(
    authMemberId: string,
    expectedMemberId: string,
): Extract<PayoutAccountActionResult, { ok: false }> | undefined {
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

function payoutAccountPath(userId: string): string {
    return `/api/v1/users/${encodeURIComponent(userId)}/payout-account`;
}

function payoutAccountsPath(userId: string, accountId?: string): string {
    const base = `/api/v1/users/${encodeURIComponent(userId)}/payout-accounts`;

    return accountId ? `${base}/${encodeURIComponent(accountId)}` : base;
}

function readVerificationStatus(value: unknown): PayoutVerificationStatus | undefined {
    return value === "PENDING" || value === "VERIFIED" || value === "FAILED"
        ? value
        : undefined;
}

function toBankAccount(value: unknown): BankAccount | undefined {
    if (!isRecord(value)) {
        return undefined;
    }

    const id = readUuidString(value.accountId);

    if (!id) {
        return undefined;
    }

    const verificationStatus = readVerificationStatus(value.verificationStatus);

    if (!verificationStatus) {
        return undefined;
    }

    return {
        id,
        holderName: typeof value.holderName === "string" ? value.holderName : "",
        bankName: typeof value.bankName === "string" ? value.bankName : "",
        bankCode:
            typeof value.bankCode === "string" && value.bankCode.trim() !== ""
                ? value.bankCode.trim()
                : undefined,
        last4: typeof value.last4 === "string" ? value.last4 : "",
        verificationStatus,
        defaultAccount: value.defaultAccount === true,
        stripeAccountId:
            typeof value.stripeAccountId === "string" ? value.stripeAccountId : undefined,
        externalAccountId:
            typeof value.externalAccountId === "string" ? value.externalAccountId : undefined,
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

function readErrorCode(value: unknown): number | undefined {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }

    if (typeof value === "string" && value.trim() !== "") {
        const parsed = Number(value);

        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }

    return undefined;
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
                  : undefined;

        return {
            message,
            code: readErrorCode(body.code) ?? readErrorCode(body.errorCode),
        };
    } catch {
        return {};
    }
}

async function toHttpFailure(
    response: Response,
    fallbackMessage: string,
): Promise<Extract<PayoutAccountActionResult, { ok: false }>> {
    const error = await readUserApiError(response);
    const detail = error.message;
    const code = error.code;

    if (response.status === 401) {
        await clearAuthSession();

        return {
            ok: false,
            reason: "unauthorized",
            code,
            message: detail ?? AUTH_SESSION_EXPIRED_MESSAGE,
        };
    }

    if (response.status === 409) {
        return {
            ok: false,
            reason: "not_ready",
            code,
            message: detail ?? fallbackMessage,
        };
    }

    if (response.status === 502 || response.status === 503) {
        return {
            ok: false,
            reason: "unavailable",
            code,
            message: detail ?? fallbackMessage,
        };
    }

    return {
        ok: false,
        code,
        message: detail ?? fallbackMessage,
    };
}

function sortAccounts(accounts: BankAccount[]): BankAccount[] {
    return [...accounts].sort((left, right) => {
        if (left.defaultAccount !== right.defaultAccount) {
            return left.defaultAccount ? -1 : 1;
        }

        if (left.verificationStatus === right.verificationStatus) {
            return 0;
        }

        if (left.verificationStatus === "VERIFIED") {
            return -1;
        }

        if (right.verificationStatus === "VERIFIED") {
            return 1;
        }

        return 0;
    });
}

// GET /api/v1/users/{userId}/payout-accounts
export async function listPayoutAccounts(
    expectedMemberId: string,
): Promise<PayoutAccountListResult> {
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
        const response = await requestAuthorized(
            payoutAccountsPath(auth.memberId),
            auth.authorization,
        );

        if (!response.ok) {
            return toHttpFailure(
                response,
                `정산 계좌 목록을 불러오지 못했어요. (${response.status})`,
            );
        }

        const body: unknown = await response.json();

        if (!Array.isArray(body)) {
            return { ok: false, message: "정산 계좌 목록 응답 형식이 다릅니다." };
        }

        const accounts = sortAccounts(
            body
                .map((item) => toBankAccount(item))
                .filter((item): item is BankAccount => item !== undefined),
        );

        return { ok: true, data: { accounts } };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "정산 계좌 목록을 불러오지 못했어요.",
        };
    }
}

// GET /api/v1/users/{userId}/payout-account/status
export async function getPayoutAccountStatus(
    expectedMemberId: string,
): Promise<PayoutStatusResult> {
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
        const response = await requestAuthorized(
            `${payoutAccountPath(auth.memberId)}/status`,
            auth.authorization,
        );

        if (!response.ok) {
            return toHttpFailure(
                response,
                `정산 계좌 상태를 불러오지 못했어요. (${response.status})`,
            );
        }

        const body: unknown = await response.json();

        if (!isRecord(body)) {
            return { ok: false, message: "정산 계좌 상태 응답 형식이 다릅니다." };
        }

        const registrationStatus = body.registrationStatus;

        if (
            registrationStatus !== "UNREGISTERED" &&
            registrationStatus !== "INCOMPLETE" &&
            registrationStatus !== "COMPLETE"
        ) {
            return { ok: false, message: "정산 계좌 상태 응답 형식이 다릅니다." };
        }

        return { ok: true, data: { registrationStatus } };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "정산 계좌 상태를 불러오지 못했어요.",
        };
    }
}

// POST /api/v1/users/{userId}/payout-account/onboarding-link
export async function createPayoutOnboardingLink(
    expectedMemberId: string,
    purpose: PayoutOnboardingPurpose,
): Promise<PayoutOnboardingLinkResult> {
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
        const response = await requestAuthorized(
            `${payoutAccountPath(auth.memberId)}/onboarding-link`,
            auth.authorization,
            {
                method: "POST",
                body: JSON.stringify({ purpose }),
            },
        );

        if (!response.ok) {
            return toHttpFailure(
                response,
                `정산 계좌 연결 링크를 만들지 못했어요. (${response.status})`,
            );
        }

        const body: unknown = await response.json();

        if (!isRecord(body) || typeof body.url !== "string" || body.url.trim() === "") {
            return { ok: false, message: "온보딩 링크 응답 형식이 다릅니다." };
        }

        return {
            ok: true,
            data: {
                url: body.url.trim(),
                expiresAt: typeof body.expiresAt === "string" ? body.expiresAt : undefined,
                purpose:
                    body.purpose === "UPDATE" || body.purpose === "ONBOARD"
                        ? body.purpose
                        : purpose,
                linkType: typeof body.linkType === "string" ? body.linkType : undefined,
            },
        };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "정산 계좌 연결 링크를 만들지 못했어요.",
        };
    }
}

// POST /api/v1/users/{userId}/payout-account/sync
export async function syncPayoutAccounts(
    expectedMemberId: string,
): Promise<PayoutAccountListResult> {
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
        const response = await requestAuthorized(
            `${payoutAccountPath(auth.memberId)}/sync`,
            auth.authorization,
            { method: "POST" },
        );

        if (!response.ok) {
            const failure = await toHttpFailure(
                response,
                `정산 계좌를 동기화하지 못했어요. (${response.status})`,
            );

            // 매핑이 없으면 404/4201이다. 미등록 회원은 오류가 아니라 목록·상태 조회로 이어간다.
            if (
                failure.reason !== "unauthorized" &&
                failure.reason !== "expired" &&
                (response.status === 404 || failure.code === 4201)
            ) {
                return {
                    ...failure,
                    reason: "unregistered",
                };
            }

            return failure;
        }

        const body: unknown = await response.json();

        if (!Array.isArray(body)) {
            return { ok: false, message: "정산 계좌 동기화 응답 형식이 다릅니다." };
        }

        const accounts = sortAccounts(
            body
                .map((item) => toBankAccount(item))
                .filter((item): item is BankAccount => item !== undefined),
        );

        return { ok: true, data: { accounts } };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : "정산 계좌를 동기화하지 못했어요.",
        };
    }
}

// POST /api/v1/users/{userId}/payout-accounts  body: { bankAccountToken }
export async function addPayoutBankAccount(
    expectedMemberId: string,
    bankAccountToken: string,
): Promise<PayoutAccountItemResult> {
    const auth = await requireAuthMember();

    if (!auth.ok) {
        return auth;
    }

    const memberMismatch = assertExpectedMember(auth.memberId, expectedMemberId);

    if (memberMismatch) {
        return memberMismatch;
    }

    const token = bankAccountToken.trim();

    if (!token.startsWith("btok_")) {
        return { ok: false, message: "은행 계좌 토큰이 올바르지 않아요." };
    }

    try {
        readUserApiUrl();
        const response = await requestAuthorized(
            payoutAccountsPath(auth.memberId),
            auth.authorization,
            {
                method: "POST",
                body: JSON.stringify({ bankAccountToken: token }),
            },
        );

        if (!response.ok) {
            return toHttpFailure(
                response,
                `은행 계좌를 추가하지 못했어요. (${response.status})`,
            );
        }

        const body: unknown = await response.json();
        const account = toBankAccount(body);

        if (!account) {
            return { ok: false, message: "은행 계좌 추가 응답 형식이 다릅니다." };
        }

        return { ok: true, data: { account } };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error ? error.message : "은행 계좌를 추가하지 못했어요.",
        };
    }
}

// PUT /api/v1/users/{userId}/payout-accounts/{accountId}/default
export async function markDefaultPayoutAccount(
    expectedMemberId: string,
    accountId: string,
): Promise<PayoutAccountItemResult> {
    const auth = await requireAuthMember();

    if (!auth.ok) {
        return auth;
    }

    const memberMismatch = assertExpectedMember(auth.memberId, expectedMemberId);

    if (memberMismatch) {
        return memberMismatch;
    }

    const trimmedId = accountId.trim();

    if (trimmedId === "") {
        return { ok: false, message: "계좌 정보가 올바르지 않아요." };
    }

    try {
        readUserApiUrl();
        const response = await requestAuthorized(
            `${payoutAccountsPath(auth.memberId, trimmedId)}/default`,
            auth.authorization,
            { method: "PUT" },
        );

        if (!response.ok) {
            return toHttpFailure(
                response,
                `기본 계좌를 지정하지 못했어요. (${response.status})`,
            );
        }

        const body: unknown = await response.json();
        const account = toBankAccount(body);

        if (!account) {
            return { ok: false, message: "기본 계좌 지정 응답 형식이 다릅니다." };
        }

        return { ok: true, data: { account } };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error ? error.message : "기본 계좌를 지정하지 못했어요.",
        };
    }
}

// DELETE /api/v1/users/{userId}/payout-accounts/{accountId}
export async function deletePayoutAccount(
    expectedMemberId: string,
    accountId: string,
): Promise<PayoutAccountActionResult> {
    const auth = await requireAuthMember();

    if (!auth.ok) {
        return auth;
    }

    const memberMismatch = assertExpectedMember(auth.memberId, expectedMemberId);

    if (memberMismatch) {
        return memberMismatch;
    }

    const trimmedId = accountId.trim();

    if (trimmedId === "") {
        return { ok: false, message: "계좌 정보가 올바르지 않아요." };
    }

    try {
        readUserApiUrl();
        const response = await requestAuthorized(
            payoutAccountsPath(auth.memberId, trimmedId),
            auth.authorization,
            { method: "DELETE" },
        );

        if (!response.ok) {
            // 백엔드는 Stripe 외부계좌 삭제 실패도 5020 온보딩 문구를 쓴다.
            const failure = await toHttpFailure(
                response,
                `정산 계좌를 삭제하지 못했어요. (${response.status})`,
            );

            if (response.status === 502 || response.status === 503) {
                return {
                    ...failure,
                    message:
                        "Stripe에서 이 계좌를 지우지 못했어요. 기본·마지막 계좌는 삭제가 막힐 수 있어요. 다른 계좌를 추가한 뒤 다시 시도해 주세요.",
                };
            }

            return failure;
        }

        return { ok: true };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error ? error.message : "정산 계좌를 삭제하지 못했어요.",
        };
    }
}
