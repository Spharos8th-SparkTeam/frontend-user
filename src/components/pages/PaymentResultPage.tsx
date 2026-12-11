"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { Text } from "@/components/atoms/Text";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import { PaymentCheckoutTemplate } from "@/components/templates/PaymentCheckoutTemplate";
import { AUTH_SESSION_EXPIRED_MESSAGE } from "@/features/auth/model/AuthSession";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { getPaymentDetail, type PaymentDetail } from "@/features/payment/api/PaymentApi";
import { clearPaymentIdempotencyKey } from "@/features/payment/model/PaymentCreate";
import { formatUsd } from "@/features/product/model/Product";

type PaymentResultPageProps = {
    kind: "success" | "cancel";
};

export function PaymentResultPage({ kind }: PaymentResultPageProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const paymentUuid = searchParams.get("paymentUuid")?.trim() ?? "";
    const { member, clearDisplayMember } = useMemberSession();
    const [detail, setDetail] = useState<PaymentDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [loginOpen, setLoginOpen] = useState(false);

    const title = kind === "success" ? "결제 결과 확인" : "결제 취소·중단";
    const description =
        kind === "success"
            ? "Stripe Checkout 이후 결제 상태를 확인해요. 최종 승인은 웹훅 반영 후 SUCCEEDED로 바뀝니다."
            : "결제를 취소했거나 창을 닫았어요. 상태만 확인하고, 필요하면 다시 결제할 수 있어요.";

    useEffect(() => {
        let cancelled = false;

        async function loadDetail() {
            if (!member) {
                setLoading(false);
                setError("로그인이 필요합니다.");
                setLoginOpen(true);
                return;
            }

            if (!paymentUuid) {
                setLoading(false);
                setError("paymentUuid가 없어 결제 상태를 확인할 수 없어요.");
                return;
            }

            setLoading(true);
            setError("");

            const result = await getPaymentDetail(paymentUuid);

            if (cancelled) {
                return;
            }

            if (!result.ok) {
                if (
                    result.message === AUTH_SESSION_EXPIRED_MESSAGE ||
                    result.message.includes("로그인")
                ) {
                    clearDisplayMember();
                    setLoginOpen(true);
                }

                setDetail(null);
                setError(result.message);
                setLoading(false);
                return;
            }

            setDetail(result.detail);

            // 성공·만료 후에는 같은 거래의 멱등 키를 비워 재결제가 새 키를 쓰게 한다.
            if (
                result.detail.status === "SUCCEEDED" ||
                result.detail.status === "CANCELED" ||
                result.detail.status === "CANCELLED" ||
                result.detail.status === "FAILED"
            ) {
                if (result.detail.tradeUuid) {
                    clearPaymentIdempotencyKey(result.detail.tradeUuid);
                }
            }

            setLoading(false);
        }

        void loadDetail();

        return () => {
            cancelled = true;
        };
    }, [clearDisplayMember, member, paymentUuid]);

    // PROCESSING이면 웹훅 반영을 기다리며 몇 번 더 조회한다.
    useEffect(() => {
        if (!detail || detail.status !== "PROCESSING" || kind !== "success") {
            return;
        }

        let cancelled = false;
        let attempts = 0;
        const timer = window.setInterval(() => {
            attempts += 1;

            void (async () => {
                const result = await getPaymentDetail(detail.paymentUuid);

                if (cancelled || !result.ok) {
                    return;
                }

                setDetail(result.detail);

                if (result.detail.status !== "PROCESSING" || attempts >= 8) {
                    window.clearInterval(timer);
                }
            })();
        }, 2500);

        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [detail, kind]);

    return (
        <>
            <PaymentCheckoutTemplate
                backHref="/orders?tab=buy"
                backLabel="구매 내역으로"
                description={description}
            >
                <section className="clay-panel rounded-clay p-5 sm:p-6">
                    <Text variant="eyebrow">PAYMENT</Text>
                    <h1 className="mt-2 text-xl font-semibold text-[#29264B]">{title}</h1>

                    {loading ? (
                        <p className="mt-4 text-sm text-clay-muted">결제 상태를 불러오는 중이에요.</p>
                    ) : null}

                    {!loading && error ? (
                        <p className="mt-4 text-sm text-[#8454E8]">{error}</p>
                    ) : null}

                    {!loading && detail ? (
                        <dl className="mt-6 grid gap-3 text-sm text-[#29264B]">
                            <div className="flex justify-between gap-4">
                                <dt className="text-clay-muted">상태</dt>
                                <dd className="font-medium">{detail.statusLabel}</dd>
                            </div>
                            <div className="flex justify-between gap-4">
                                <dt className="text-clay-muted">금액</dt>
                                <dd className="font-medium">
                                    {formatUsd(detail.amount)} {detail.currencyCode}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-4">
                                <dt className="text-clay-muted">수단</dt>
                                <dd>{detail.methodLabel}</dd>
                            </div>
                            {detail.productName ? (
                                <div className="flex justify-between gap-4">
                                    <dt className="text-clay-muted">상품</dt>
                                    <dd className="text-right">{detail.productName}</dd>
                                </div>
                            ) : null}
                            {detail.approvedAt ? (
                                <div className="flex justify-between gap-4">
                                    <dt className="text-clay-muted">승인 시각</dt>
                                    <dd>{detail.approvedAt}</dd>
                                </div>
                            ) : null}
                            {kind === "success" && detail.status === "PROCESSING" ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    아직 승인 웹훅이 반영되지 않았을 수 있어요. 잠시 후 주문
                                    상세에서도 확인할 수 있어요.
                                </p>
                            ) : null}
                            {kind === "cancel" ? (
                                <p className="mt-2 text-xs text-clay-muted">
                                    Cancel URL 도달만으로 자동 취소되지 않아요. 만료·웹훅 이후에
                                    상태가 바뀔 수 있어요.
                                </p>
                            ) : null}
                        </dl>
                    ) : null}

                    <div className="mt-8 flex flex-wrap gap-3">
                        {detail?.tradeUuid ? (
                            <Button
                                onClick={() => {
                                    router.push(
                                        `/payments/checkout/${encodeURIComponent(detail.tradeUuid)}`,
                                    );
                                }}
                            >
                                다시 결제하기
                            </Button>
                        ) : null}
                        <Button variant="secondary" onClick={() => router.push("/orders?tab=buy")}>
                            구매 내역
                        </Button>
                        <Link
                            href="/chat"
                            className="inline-flex items-center text-sm font-medium text-[#8454E8]"
                        >
                            채팅으로
                        </Link>
                    </div>
                </section>
            </PaymentCheckoutTemplate>

            {loginOpen ? (
                <LoginRequiredDialog
                    message="로그인이 필요한 서비스입니다."
                    cancelLabel="취소"
                    confirmLabel="확인"
                    onCancel={() => setLoginOpen(false)}
                    onConfirm={() => {
                        const nextPath = paymentUuid
                            ? kind === "success"
                                ? `/payments/success?paymentUuid=${encodeURIComponent(paymentUuid)}`
                                : `/payments/cancel?paymentUuid=${encodeURIComponent(paymentUuid)}`
                            : kind === "success"
                              ? "/payments/success"
                              : "/payments/cancel";
                        router.push(`/login?next=${encodeURIComponent(nextPath)}`);
                    }}
                />
            ) : null}
        </>
    );
}
