"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import { BankAccountCard } from "@/components/organisms/BankAccountCard";
import { BankAccountTemplate } from "@/components/templates/BankAccountTemplate";
import {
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
        // private mode 등에서는 플래그 없이 진입 sync만 한다.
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
    const [deleteTarget, setDeleteTarget] = useState<BankAccount | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [notice, setNotice] = useState<Notice | null>(null);

    async function refreshAccounts(
        expectedMemberId: string,
        withSync: boolean,
    ): Promise<AccountsSnapshot> {
        let syncedAccounts: BankAccount[] | undefined;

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
                return { accounts: [] };
            } else if (synced.reason !== "unavailable") {
                // 매핑 전 sync 404는 목록 조회로 이어간다.
                setNotice({ text: synced.message, tone: "error" });
            }
        }

        const [statusResult, listResult] = await Promise.all([
            getPayoutAccountStatus(expectedMemberId),
            listPayoutAccounts(expectedMemberId),
        ]);

        let nextStatus: PayoutRegistrationStatus | undefined;

        if (!statusResult.ok) {
            if (
                statusResult.reason === "expired" ||
                statusResult.reason === "unauthorized"
            ) {
                clearDisplayMember();
                setLoginOpen(true);
            }

            setNotice({ text: statusResult.message, tone: "error" });
        } else {
            nextStatus = statusResult.data.registrationStatus;
            setRegistrationStatus(nextStatus);
        }

        if (!listResult.ok) {
            if (
                listResult.reason === "expired" ||
                listResult.reason === "unauthorized"
            ) {
                clearDisplayMember();
                setLoginOpen(true);
            }

            setAccounts([]);
            setNotice({ text: listResult.message, tone: "error" });
            return { status: nextStatus, accounts: syncedAccounts ?? [] };
        }

        setAccounts(listResult.data.accounts);
        return { status: nextStatus, accounts: listResult.data.accounts };
    }

    useEffect(() => {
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
        const isStripeRefresh =
            searchParams.get(STRIPE_REFRESH_QUERY) === STRIPE_REFRESH_VALUE;
        const justReturnedFromStripe = consumeStripeReturnPending();
        let cancelled = false;

        void (async () => {
            // return-url은 쿼리 없이 /mypage/accounts 이므로 진입 시 sync로 계좌를 저장한다.
            let snapshot = await refreshAccounts(memberId, true);

            if (cancelled) {
                return;
            }

            // Stripe 반영이 늦을 수 있어 복귀 직후에는 짧게 재시도한다.
            if (justReturnedFromStripe && shouldRetryStripeSync(snapshot)) {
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

            if (justReturnedFromStripe) {
                setNotice({
                    text:
                        snapshot.accounts.length > 0
                            ? "Stripe 연결 결과를 반영했어요."
                            : "Stripe에서 돌아왔어요. 계좌가 보이면 연동이 완료된 상태예요.",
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
                    if (
                        linkResult.reason === "expired" ||
                        linkResult.reason === "unauthorized"
                    ) {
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
    const description =
        registrationStatus === "UNREGISTERED"
            ? "Stripe Connect로 정산 계좌를 연결해요."
            : `정산 계좌 ${accounts.length}/${BANK_ACCOUNT_LIMIT}개 · 상태 ${registrationStatus}`;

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

    async function handleSetDefault(account: BankAccount) {
        if (!memberId) {
            setLoginOpen(true);
            return;
        }

        setSubmitting(true);
        const result = await markDefaultPayoutAccount(memberId, account.id);
        setSubmitting(false);

        if (!result.ok) {
            setNotice({ text: result.message, tone: "error" });
            return;
        }

        await refreshAccounts(memberId, false);
        setNotice({ text: "기본 계좌로 지정했어요.", tone: "success" });
    }

    async function handleDeleteConfirm() {
        if (!memberId || !deleteTarget) {
            setLoginOpen(true);
            return;
        }

        setSubmitting(true);
        const result = await deletePayoutAccount(memberId, deleteTarget.id);
        setSubmitting(false);

        if (!result.ok) {
            setNotice({ text: result.message, tone: "error" });
            setDeleteTarget(null);
            return;
        }

        setDeleteTarget(null);
        await refreshAccounts(memberId, false);
        setNotice({ text: "계좌를 삭제했어요.", tone: "success" });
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
                            {registrationStatus === "UNREGISTERED" ||
                            registrationStatus === "INCOMPLETE" ? (
                                <Button
                                    variant="primary"
                                    disabled={submitting}
                                    onClick={() => {
                                        void startOnboarding("ONBOARD");
                                    }}
                                >
                                    Stripe 연결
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
                                            void startOnboarding("UPDATE");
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
                        등록된 정산 계좌가 없어요. Stripe 연결을 먼저 완료해 주세요.
                    </p>
                ) : (
                    accounts.map((account) => (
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
                    ))
                )}
            </BankAccountTemplate>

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
