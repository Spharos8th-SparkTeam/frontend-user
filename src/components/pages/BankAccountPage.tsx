"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import { BankAccountCard } from "@/components/organisms/BankAccountCard";
import { BankAccountFormDialog } from "@/components/organisms/BankAccountFormDialog";
import { BankAccountTemplate } from "@/components/templates/BankAccountTemplate";
import { createStripeBankAccountToken } from "@/features/account/api/CreateStripeBankAccountToken";
import {
    addPayoutBankAccount,
    createPayoutOnboardingLink,
    deletePayoutAccount,
    getPayoutAccountStatus,
    listPayoutAccounts,
    markDefaultPayoutAccount,
    syncPayoutAccounts,
} from "@/features/account/api/PayoutAccountApi";
import {
    BANK_ACCOUNT_LIMIT,
    type BankAccount,
    type BankAccountDraft,
    type PayoutRegistrationStatus,
} from "@/features/account/model/BankAccount";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { useMemberSession } from "@/features/auth/model/MemberSession";

type Notice = {
    text: string;
    tone: "success" | "error";
};

const ACCOUNTS_LOGIN_NEXT = "/mypage/accounts";
// 회원 서비스 Stripe refresh-url 쿼리. return-url에는 쿼리가 없다.
const STRIPE_REFRESH_QUERY = "stripe";
const STRIPE_REFRESH_VALUE = "refresh";
// Stripe로 나가기 직전에 심고, 복귀 직후 자동 sync·재시도에 쓴다.
const STRIPE_RETURN_FLAG_KEY = "payout.stripeReturn";
const STRIPE_SYNC_RETRY_DELAY_MS = 1500;
const STRIPE_SYNC_RETRY_LIMIT = 2;

type AccountsSnapshot = {
    ok: boolean;
    status?: PayoutRegistrationStatus;
    accounts: BankAccount[];
};

function readMemberId(member: { memberId?: string } | null): string | undefined {
    const memberId = member?.memberId?.trim();

    return memberId && memberId !== "" ? memberId : undefined;
}

function markStripeReturnPending() {
    try {
        sessionStorage.setItem(STRIPE_RETURN_FLAG_KEY, "1");
    } catch {
        // private mode 등에서는 플래그 없이 목록·상태만 조회한다.
    }
}

function consumeStripeReturnPending(): boolean {
    try {
        const pending = sessionStorage.getItem(STRIPE_RETURN_FLAG_KEY) === "1";

        if (pending) {
            sessionStorage.removeItem(STRIPE_RETURN_FLAG_KEY);
        }

        return pending;
    } catch {
        return false;
    }
}

function shouldRetryStripeSync(snapshot: AccountsSnapshot): boolean {
    if (snapshot.status === "INCOMPLETE") {
        return true;
    }

    if (snapshot.status === "COMPLETE" && snapshot.accounts.length === 0) {
        return true;
    }

    return snapshot.accounts.some((account) => account.verificationStatus === "PENDING");
}

function wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
        window.setTimeout(resolve, ms);
    });
}

// sync·목록 중 더 많은 활성 계좌를 우선해, 누락 없이 나열한다.
function pickAccountsForDisplay(
    synced: BankAccount[] | undefined,
    listed: BankAccount[],
): BankAccount[] {
    if (!synced || synced.length === 0) {
        return listed;
    }

    if (listed.length === 0) {
        return synced;
    }

    const byId = new Map<string, BankAccount>();

    for (const account of [...listed, ...synced]) {
        byId.set(account.id, account);
    }

    return [...byId.values()].sort((left, right) => {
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

export function BankAccountPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { member, clearDisplayMember } = useMemberSession();
    const memberId = readMemberId(member);
    const [accounts, setAccounts] = useState<BankAccount[]>([]);
    const [registrationStatus, setRegistrationStatus] =
        useState<PayoutRegistrationStatus>("UNREGISTERED");
    const [ready, setReady] = useState(false);
    const [loginOpen, setLoginOpen] = useState(false);
    const [formOpen, setFormOpen] = useState(false);
    const [formError, setFormError] = useState("");
    const [deleteTarget, setDeleteTarget] = useState<BankAccount | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [notice, setNotice] = useState<Notice | null>(null);

    async function refreshAccounts(
        expectedMemberId: string,
        withSync: boolean,
    ): Promise<AccountsSnapshot> {
        let syncedAccounts: BankAccount[] | undefined;
        let ok = true;

        if (withSync) {
            const synced = await syncPayoutAccounts(expectedMemberId);

            if (synced.ok) {
                syncedAccounts = synced.data.accounts;
                setAccounts(syncedAccounts);
            } else if (
                synced.reason === "expired" ||
                synced.reason === "unauthorized" ||
                synced.message === AUTH_SESSION_EXPIRED_MESSAGE
            ) {
                clearDisplayMember();
                setLoginOpen(true);
                setNotice({ text: synced.message, tone: "error" });
                return { ok: false, accounts: [] };
            } else if (synced.reason === "unregistered") {
                // 미등록 회원의 sync 404/4201은 정상이다. 상태·목록 조회로 이어간다.
            } else {
                // 502·503 포함 sync 실패는 목록이 남아 있어도 오류로 남긴다.
                ok = false;
                setNotice({ text: synced.message, tone: "error" });
            }
        }

        const [statusResult, listResult] = await Promise.all([
            getPayoutAccountStatus(expectedMemberId),
            listPayoutAccounts(expectedMemberId),
        ]);

        let nextStatus: PayoutRegistrationStatus | undefined;

        if (!statusResult.ok) {
            ok = false;

            if (statusResult.reason === "expired" || statusResult.reason === "unauthorized") {
                clearDisplayMember();
                setLoginOpen(true);
            }

            setNotice({ text: statusResult.message, tone: "error" });
        } else {
            nextStatus = statusResult.data.registrationStatus;
            setRegistrationStatus(nextStatus);
        }

        if (!listResult.ok) {
            ok = false;

            if (listResult.reason === "expired" || listResult.reason === "unauthorized") {
                clearDisplayMember();
                setLoginOpen(true);
            }

            const fallback = syncedAccounts ?? [];
            setAccounts(fallback);
            setNotice({ text: listResult.message, tone: "error" });
            return { ok, status: nextStatus, accounts: fallback };
        }

        const nextAccounts = pickAccountsForDisplay(syncedAccounts, listResult.data.accounts);
        setAccounts(nextAccounts);
        return { ok, status: nextStatus, accounts: nextAccounts };
    }

    useEffect(() => {
        setFormOpen(false);
        setFormError("");
        setDeleteTarget(null);
        setSubmitting(false);
        setNotice(null);

        if (!member || !memberId) {
            setAccounts([]);
            setRegistrationStatus("UNREGISTERED");
            setReady(true);
            setLoginOpen(true);
            return;
        }

        setLoginOpen(false);
        const isStripeRefresh = searchParams.get(STRIPE_REFRESH_QUERY) === STRIPE_REFRESH_VALUE;
        const justReturnedFromStripe = consumeStripeReturnPending();
        let cancelled = false;

        void (async () => {
            // 인증이 끝난 계좌만 있으면 목록·상태만 본다. sync는 Stripe 기본 계좌로 DB 기본값을 덮을 수 있다.
            let snapshot = await refreshAccounts(memberId, justReturnedFromStripe);

            if (cancelled) {
                return;
            }

            // 복귀 재시도보다 Stripe 완료가 늦으면 DB가 PENDING에 남는다. 일반 진입에서도 다시 sync한다.
            if (!justReturnedFromStripe && snapshot.ok && shouldRetryStripeSync(snapshot)) {
                snapshot = await refreshAccounts(memberId, true);

                if (cancelled) {
                    return;
                }
            }

            // Stripe 반영이 늦을 수 있어 미완료·대기 상태면 짧게 재시도한다.
            if (shouldRetryStripeSync(snapshot)) {
                for (let attempt = 0; attempt < STRIPE_SYNC_RETRY_LIMIT; attempt += 1) {
                    await wait(STRIPE_SYNC_RETRY_DELAY_MS);

                    if (cancelled) {
                        return;
                    }

                    snapshot = await refreshAccounts(memberId, true);

                    if (!shouldRetryStripeSync(snapshot)) {
                        break;
                    }
                }
            }

            if (cancelled) {
                return;
            }

            if (justReturnedFromStripe && snapshot.ok) {
                setNotice({
                    text:
                        snapshot.accounts.length > 1
                            ? `정산 계좌 연결 결과를 반영했어요. 정산 계좌 ${snapshot.accounts.length}개를 불러왔어요.`
                            : snapshot.accounts.length === 1
                              ? "정산 계좌 연결 결과를 반영했어요."
                              : "정산 계좌 연결을 확인하는 중이에요. 계좌가 보이면 연결이 끝난 상태예요.",
                    tone: "success",
                });
            }

            if (isStripeRefresh) {
                setSubmitting(true);
                const purpose = snapshot.status === "COMPLETE" ? "UPDATE" : "ONBOARD";
                const linkResult = await createPayoutOnboardingLink(memberId, purpose);

                if (cancelled) {
                    return;
                }

                setSubmitting(false);

                if (!linkResult.ok) {
                    if (linkResult.reason === "expired" || linkResult.reason === "unauthorized") {
                        clearDisplayMember();
                        setLoginOpen(true);
                    }

                    setNotice({ text: linkResult.message, tone: "error" });
                    router.replace(ACCOUNTS_LOGIN_NEXT);
                    setReady(true);
                    return;
                }

                markStripeReturnPending();
                window.location.assign(linkResult.data.url);
                return;
            }

            setReady(true);
        })();

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- memberId·Stripe 갱신 쿼리만 다시 읽는다
    }, [memberId, searchParams]);

    const atLimit = accounts.length >= BANK_ACCOUNT_LIMIT;
    const needsOnboarding =
        registrationStatus === "UNREGISTERED" || registrationStatus === "INCOMPLETE";
    const description = needsOnboarding
        ? "정산 계좌를 연결해요."
        : `정산 계좌 ${accounts.length}/${BANK_ACCOUNT_LIMIT}개`;

    // 신규(ONBOARD)·수정(UPDATE)은 Stripe 호스팅, 추가는 btok_ POST다.
    async function startOnboarding(purpose: "ONBOARD" | "UPDATE") {
        if (!memberId) {
            setLoginOpen(true);
            return;
        }

        setSubmitting(true);
        setNotice(null);

        const result = await createPayoutOnboardingLink(memberId, purpose);

        setSubmitting(false);

        if (!result.ok) {
            if (result.reason === "expired" || result.reason === "unauthorized") {
                clearDisplayMember();
                setLoginOpen(true);
            }

            setNotice({ text: result.message, tone: "error" });
            return;
        }

        markStripeReturnPending();
        window.location.assign(result.data.url);
    }

    async function handleAddBank(draft: BankAccountDraft) {
        if (!memberId) {
            setLoginOpen(true);
            return;
        }

        setSubmitting(true);
        setFormError("");
        setNotice(null);

        try {
            const tokenResult = await createStripeBankAccountToken(draft);

            if (!tokenResult.ok) {
                setFormError(tokenResult.message);
                return;
            }

            const result = await addPayoutBankAccount(memberId, tokenResult.bankAccountToken);

            if (!result.ok) {
                if (result.reason === "expired" || result.reason === "unauthorized") {
                    clearDisplayMember();
                    setLoginOpen(true);
                }

                setFormError(result.message);
                return;
            }

            // add API가 sync까지 하므로 목록·상태만 다시 읽어 기존+신규를 모두 반영한다.
            const snapshot = await refreshAccounts(memberId, false);
            setFormOpen(false);

            if (snapshot.ok) {
                setNotice({ text: "은행 계좌를 추가했어요.", tone: "success" });
            }
        } catch (error) {
            setFormError(error instanceof Error ? error.message : "은행 계좌를 추가하지 못했어요.");
        } finally {
            setSubmitting(false);
        }
    }

    async function handleSetDefault(account: BankAccount) {
        if (!memberId) {
            setLoginOpen(true);
            return;
        }

        setSubmitting(true);

        try {
            const result = await markDefaultPayoutAccount(memberId, account.id);

            if (!result.ok) {
                setNotice({ text: result.message, tone: "error" });
                return;
            }

            const snapshot = await refreshAccounts(memberId, false);

            if (snapshot.ok) {
                setNotice({ text: "기본 계좌로 지정했어요.", tone: "success" });
            }
        } finally {
            setSubmitting(false);
        }
    }

    async function handleDeleteConfirm() {
        if (!memberId || !deleteTarget) {
            setLoginOpen(true);
            return;
        }

        setSubmitting(true);

        try {
            const result = await deletePayoutAccount(memberId, deleteTarget.id);

            if (!result.ok) {
                setNotice({ text: result.message, tone: "error" });
                setDeleteTarget(null);
                return;
            }

            setDeleteTarget(null);
            const snapshot = await refreshAccounts(memberId, false);

            if (snapshot.ok) {
                setNotice({ text: "계좌를 삭제했어요.", tone: "success" });
            }
        } finally {
            setSubmitting(false);
        }
    }

    if (!ready) {
        return (
            <BankAccountTemplate description="계좌 정보를 불러오는 중이에요." actions={null}>
                <p className="text-sm text-clay-muted">잠시만 기다려 주세요.</p>
            </BankAccountTemplate>
        );
    }

    return (
        <>
            <BankAccountTemplate
                description={description}
                actions={
                    member ? (
                        <div className="flex flex-wrap gap-2">
                            {needsOnboarding ? (
                                <Button
                                    variant="primary"
                                    disabled={submitting}
                                    onClick={() => {
                                        void startOnboarding("ONBOARD");
                                    }}
                                >
                                    정산 계좌 연결
                                </Button>
                            ) : (
                                <>
                                    <Button
                                        variant="secondary"
                                        disabled={submitting}
                                        onClick={() => {
                                            void startOnboarding("UPDATE");
                                        }}
                                    >
                                        계좌 정보 수정
                                    </Button>
                                    <Button
                                        variant="primary"
                                        disabled={submitting || atLimit}
                                        onClick={() => {
                                            setFormError("");
                                            setFormOpen(true);
                                        }}
                                    >
                                        은행 계좌 추가
                                    </Button>
                                </>
                            )}
                        </div>
                    ) : null
                }
                notice={
                    notice ? (
                        <p
                            className={`rounded-2xl px-4 py-3 text-sm ${
                                notice.tone === "success"
                                    ? "bg-clay-butter/80 text-clay-navy"
                                    : "bg-clay-peach/50 text-clay-purple"
                            }`}
                        >
                            {notice.text}
                        </p>
                    ) : null
                }
            >
                {!member ? (
                    <p className="text-sm text-clay-purple">로그인이 필요한 서비스입니다.</p>
                ) : accounts.length === 0 ? (
                    <p className="text-sm text-clay-muted">
                        등록된 정산 계좌가 없어요. 정산 계좌 연결을 먼저 완료해 주세요.
                    </p>
                ) : (
                    <div className="flex flex-col gap-3">
                        {accounts.map((account) => (
                            <BankAccountCard
                                key={account.id}
                                account={account}
                                onSetDefault={(target) => {
                                    void handleSetDefault(target);
                                }}
                                onDelete={(target) => {
                                    setNotice(null);
                                    setDeleteTarget(target);
                                }}
                            />
                        ))}
                    </div>
                )}
            </BankAccountTemplate>

            {formOpen ? (
                <BankAccountFormDialog
                    submitting={submitting}
                    error={formError}
                    onClose={() => {
                        setFormOpen(false);
                        setFormError("");
                    }}
                    onSubmit={(draft) => {
                        void handleAddBank(draft);
                    }}
                />
            ) : null}

            {deleteTarget ? (
                <ConfirmDialog
                    message="이 계좌를 삭제할까요?"
                    cancelLabel="취소"
                    confirmLabel="삭제"
                    onCancel={() => setDeleteTarget(null)}
                    onConfirm={() => {
                        void handleDeleteConfirm();
                    }}
                />
            ) : null}

            {loginOpen ? (
                <LoginRequiredDialog
                    message="로그인이 필요한 서비스입니다."
                    cancelLabel="취소"
                    confirmLabel="확인"
                    onCancel={() => {
                        setLoginOpen(false);
                        router.push("/mypage");
                    }}
                    onConfirm={() => {
                        router.push(`/login?next=${encodeURIComponent(ACCOUNTS_LOGIN_NEXT)}`);
                    }}
                />
            ) : null}
        </>
    );
}
