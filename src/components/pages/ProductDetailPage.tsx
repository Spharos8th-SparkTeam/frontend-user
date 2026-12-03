"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/atoms/Avatar";
import { Badge, type SaleBadgeStatus } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Text } from "@/components/atoms/Text";
import { ProductGallery } from "@/components/organisms/ProductGallery";
import { ProductReportDialog } from "@/components/organisms/ProductReportDialog";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import { ProductManageSection } from "@/components/organisms/ProductManageSection";
import type { ProductDetail } from "@/features/product/api/GetProductDetail";
import { getVisibleLikeCount } from "@/features/product/api/GetHomeProductList";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import {
    openOrCreateProductChatRoom,
    sendPurchaseRequestMessage,
} from "@/features/chat/api/GetChatList";
import { getChatHref } from "@/features/chat/model/Chat";
import { toggleProductWish, useWishedIds } from "@/features/product/model/WishList";
import { SALE_STATUS, formatUsd, type SaleStatus } from "@/features/product/model/Product";
import { isMemberSeller, type ProductReview } from "@/features/product/model/Seller";
import { useSellerPublicProfile } from "@/features/product/model/SellerPublicProfile";

const STATUS_BADGE: Record<SaleStatus, SaleBadgeStatus> = {
    [SALE_STATUS.ON_SALE]: "onSale",
    [SALE_STATUS.RESERVED]: "reserved",
    [SALE_STATUS.SOLD]: "sold",
};

const STATUS_LABEL: Record<SaleStatus, string> = {
    [SALE_STATUS.ON_SALE]: "판매중",
    [SALE_STATUS.RESERVED]: "예약중",
    [SALE_STATUS.SOLD]: "판매완료",
};

type ProductDetailPageProps = {
    detail: ProductDetail;
};

function formatCount(value: number): string {
    return new Intl.NumberFormat("ko-KR").format(value);
}

function averageReviewRating(reviews: ProductReview[]): string {
    if (reviews.length === 0) {
        return "0.0";
    }

    const total = reviews.reduce((sum, review) => sum + review.rating, 0);

    return (total / reviews.length).toFixed(1);
}

export function ProductDetailPage({ detail }: ProductDetailPageProps) {
    const router = useRouter();
    const { member } = useMemberSession();
    const liveSellerProfile = useSellerPublicProfile(detail.seller.id);
    const wishedIds = useWishedIds();
    const [reportOpen, setReportOpen] = useState(false);
    const [reported, setReported] = useState(false);
    const [loginOpen, setLoginOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [reserveChatOpen, setReserveChatOpen] = useState(false);
    const [actionMessage, setActionMessage] = useState("");
    const { product, seller } = detail;
    const wished = wishedIds.has(product.id);
    const sold = product.saleStatus === SALE_STATUS.SOLD;
    const reserved = product.saleStatus === SALE_STATUS.RESERVED;
    const wishCount = getVisibleLikeCount(product, wished);
    // 로그인한 회원이 올린 상품이면 구매자용 버튼 대신 관리 영역을 보여 준다.
    const isMine = isMemberSeller(seller.id, member?.memberId);
    // 서버 seller.imageUrl과 같은 판매자 공개 프로필을 쓴다.
    const sellerDisplayName = liveSellerProfile?.name || seller.name;
    const sellerDisplayImageUrl = liveSellerProfile?.imageUrl || seller.imageUrl;

    function requireMember(action: () => void) {
        if (!member) {
            setLoginOpen(true);
            return;
        }

        action();
    }

    function openProductChat() {
        const room = openOrCreateProductChatRoom({
            productId: product.id,
            productTitle: product.title,
            productImageUrl: product.imageUrl,
            productPrice: product.price,
            productStatus: STATUS_LABEL[product.saleStatus],
            sellerId: seller.id,
            sellerName: sellerDisplayName,
            sellerHandle: seller.handle,
        });

        return room;
    }

    return (
        <article className="mt-20 grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
            <ProductGallery title={product.title} images={detail.images} />
            <div className="flex flex-col">
                <Text variant="catalog">
                    {product.category} · {product.country}
                </Text>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Badge
                        kind="status"
                        status={STATUS_BADGE[product.saleStatus]}
                        label={STATUS_LABEL[product.saleStatus]}
                    />
                    <span className="text-xs text-[#8A8178]">{detail.postedLabel}</span>
                </div>
                <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
                    {product.title}
                </h1>
                <p className="mt-4 text-3xl font-semibold tabular-nums tracking-tight text-[#1C1917]">
                    {formatUsd(product.price)}
                </p>
                <p className="mt-2 text-sm text-[#6F675F]">
                    배송비 {formatUsd(detail.shippingFee)} · {detail.location}
                </p>
                <p className="mt-6 text-sm leading-7 text-[#58473B]">{product.description}</p>
                <dl className="mt-6 grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-2xl bg-white border border-[#E7DFD6] px-4 py-3">
                        <dt className="text-[11px] text-[#8A8178]">조회수</dt>
                        <dd className="mt-1 font-medium text-[#1C1917]">
                            {formatCount(detail.viewCount)}
                        </dd>
                    </div>
                    <div className="rounded-2xl bg-white border border-[#E7DFD6] px-4 py-3">
                        <dt className="text-[11px] text-[#8A8178]">찜 수</dt>
                        <dd className="mt-1 font-medium text-[#1C1917]">
                            {formatCount(wishCount)}
                        </dd>
                    </div>
                </dl>
                {isMine ? (
                    <ProductManageSection
                        title="상품 관리"
                        description="수정과 삭제는 여기서 관리해요."
                        editHref={`/sell/${product.id}`}
                        editLabel="수정"
                        deleteLabel="삭제"
                        onDelete={() => setDeleteOpen(true)}
                    />
                ) : (
                    <>
                        <Link
                            href={`/sellers/${seller.id}`}
                            className="mt-6 block rounded-2xl border border-[#E7DFD6] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#CDBFB2]"
                        >
                            <div className="flex items-center gap-3">
                                <Avatar
                                    initial={sellerDisplayName}
                                    imageUrl={sellerDisplayImageUrl}
                                />
                                <div>
                                    <p className="text-sm font-medium text-[#1C1917]">
                                        {sellerDisplayName}
                                    </p>
                                    <p className="text-xs text-[#8A8178]">
                                        평점 {averageReviewRating(detail.reviews)} · 거래{" "}
                                        {formatCount(seller.sales)} · 후기{" "}
                                        {formatCount(detail.reviewCount)}
                                    </p>
                                </div>
                            </div>
                            <p className="mt-3 text-sm leading-6 text-[#6F675F]">{seller.bio}</p>
                            <p className="mt-2 text-xs text-[#8A8178]">
                                {seller.city} · 프로필 보기
                            </p>
                        </Link>
                        {reserved ? (
                            <p className="mt-4 text-sm text-[#8A5A12]">
                                예약 중이에요. 판매자에게 먼저 메시지를 남겨 주세요.
                            </p>
                        ) : null}
                        {sold ? (
                            <p className="mt-4 text-sm text-[#6F675F]">판매가 완료된 매물이에요.</p>
                        ) : null}
                        <div className="mt-6 flex flex-wrap gap-2">
                            <Button
                                variant="secondary"
                                onClick={() =>
                                    requireMember(() => {
                                        const room = openProductChat();

                                        setActionMessage("해당 상품 채팅방으로 이동합니다.");
                                        router.push(getChatHref(room.id));
                                    })
                                }
                            >
                                1:1 채팅
                            </Button>
                            {sold ? null : (
                                <Button
                                    onClick={() =>
                                        requireMember(() => {
                                            // 예약중이면 구매신청 대신 먼저 메시지 안내 모달을 연다.
                                            if (reserved) {
                                                setReserveChatOpen(true);
                                                return;
                                            }

                                            const room = openProductChat();

                                            sendPurchaseRequestMessage(room.id, {
                                                productId: product.id,
                                                productTitle: product.title,
                                                productPrice: product.price,
                                            });

                                            setActionMessage(
                                                "구매신청을 채팅으로 전달했습니다.",
                                            );
                                            router.push(getChatHref(room.id));
                                        })
                                    }
                                >
                                    구매신청하기
                                </Button>
                            )}
                        </div>
                        {sold ? null : (
                            <p className="mt-3 text-xs leading-5 text-[#8A8178]">
                                구매신청은 채팅으로 전달됩니다.
                            </p>
                        )}
                        {actionMessage ? (
                            <p className="mt-3 text-sm text-[#49382F]">{actionMessage}</p>
                        ) : null}
                        <div className="mt-3 flex gap-4">
                            <button
                                type="button"
                                onClick={() => requireMember(() => toggleProductWish(product.id))}
                                className="text-sm text-[#6F675F] underline-offset-4 hover:underline"
                            >
                                {wished ? "찜 해제" : "찜하기"}
                            </button>
                            <button
                                type="button"
                                onClick={() => requireMember(() => setReportOpen(true))}
                                className="text-sm text-[#6F675F] underline-offset-4 hover:underline"
                            >
                                신고
                            </button>
                        </div>
                        {reported ? (
                            <p className="mt-3 text-sm text-[#49382F]">신고를 접수했습니다.</p>
                        ) : null}
                    </>
                )}
            </div>
            {reportOpen ? (
                <ProductReportDialog
                    productTitle={product.title}
                    onClose={() => setReportOpen(false)}
                    onSubmit={() => {
                        setReportOpen(false);
                        setReported(true);
                    }}
                />
            ) : null}
            {deleteOpen ? (
                <ConfirmDialog
                    message="상품을 삭제하시겠습니까?"
                    cancelLabel="취소"
                    confirmLabel="확인"
                    onCancel={() => setDeleteOpen(false)}
                    onConfirm={() => {
                        // TODO: 상품 삭제 API가 열리면 DELETE /api/v1/products/{productUuid} 호출로 교체
                        setDeleteOpen(false);
                        router.push(
                            member?.memberId ? `/sellers/${member.memberId}` : "/mypage",
                        );
                    }}
                />
            ) : null}
            {reserveChatOpen ? (
                <ConfirmDialog
                    message="판매자에게 먼저 메시지를 남겨 주세요."
                    cancelLabel="취소"
                    confirmLabel="확인"
                    onCancel={() => setReserveChatOpen(false)}
                    onConfirm={() => {
                        setReserveChatOpen(false);

                        const room = openProductChat();

                        setActionMessage("해당 상품 채팅방으로 이동합니다.");
                        router.push(getChatHref(room.id));
                    }}
                />
            ) : null}
            {loginOpen ? (
                <LoginRequiredDialog
                    message="로그인이 필요한 서비스입니다."
                    cancelLabel="취소"
                    confirmLabel="확인"
                    onCancel={() => setLoginOpen(false)}
                    onConfirm={() => {
                        router.push(`/login?next=${encodeURIComponent(`/products/${product.id}`)}`);
                    }}
                />
            ) : null}
        </article>
    );
}
