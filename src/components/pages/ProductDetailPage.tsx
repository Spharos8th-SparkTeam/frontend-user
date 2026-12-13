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
import { deleteProduct } from "@/features/product/api/DeleteProductApi";
import { getVisibleLikeCount } from "@/features/product/api/GetHomeProductList";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { createChatRoom } from "@/features/chat/api/ChatApi";
import { requestChatPurchase } from "@/features/chat/api/ChatPurchaseFlow";
import {
    openOrCreateProductChatRoom,
    sendPurchaseRequestMessage,
} from "@/features/chat/api/GetChatList";
import { CHAT_PURCHASE_SYSTEM_CODE, getChatHref, type ChatRoom } from "@/features/chat/model/Chat";
import { isPlaceholderChatPeerName } from "@/features/chat/model/ChatPeerNameLabel";
import { writePendingChatSystemMessage } from "@/features/chat/model/PendingChatSystemMessage";
import { isChatRoomUuid } from "@/features/chat/model/ChatRoomId";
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
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState("");
    const [reserveChatOpen, setReserveChatOpen] = useState(false);
    const [purchaseSubmitting, setPurchaseSubmitting] = useState(false);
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

    async function openProductChat(): Promise<ChatRoom | null> {
        const input = {
            productId: product.id,
            productTitle: product.title,
            productImageUrl: product.imageUrl,
            productPrice: product.price,
            productStatus: STATUS_LABEL[product.saleStatus],
            sellerId: seller.id,
            sellerName: sellerDisplayName,
            sellerHandle: seller.handle,
        };

        const created = await createChatRoom({
            productId: input.productId,
            sellerId: input.sellerId,
            productTitle: input.productTitle,
            productImageUrl: input.productImageUrl,
            productPrice: input.productPrice,
            productStatus: input.productStatus,
            peerName: input.sellerName,
            peerHandle: input.sellerHandle,
        });

        if (created.ok) {
            return created.room;
        }

        // 연결 실패·상품 조회 502 등이면 목업 방으로라도 채팅 화면을 연다.
        if (created.fallbackMock) {
            setActionMessage(created.message);
            return openOrCreateProductChatRoom(input);
        }

        setActionMessage(created.message);
        return null;
    }

    return (
        <article className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
            <ProductGallery title={product.title} images={detail.images} />
            <div className="clay-panel flex flex-col rounded-clay p-5 sm:p-6">
                <Text variant="catalog">
                    {product.category} · {product.country}
                </Text>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Badge
                        kind="status"
                        status={STATUS_BADGE[product.saleStatus]}
                        label={STATUS_LABEL[product.saleStatus]}
                    />
                    <span className="text-xs text-clay-muted">{detail.postedLabel}</span>
                </div>
                <h1
                    className="mt-3 text-2xl font-bold tracking-tight text-clay-navy sm:text-3xl"
                    style={{ fontFamily: "var(--font-nunito), Nunito, 'Noto Sans KR', sans-serif" }}
                >
                    {product.title}
                </h1>
                <p className="mt-4 text-3xl font-bold tabular-nums tracking-tight text-clay-navy">
                    {formatUsd(product.price)}
                </p>
                <p className="mt-2 text-sm text-clay-muted">
                    배송비 {formatUsd(detail.shippingFee)} · {detail.location}
                </p>
                <p className="mt-6 text-sm leading-7 text-clay-muted">{product.description}</p>
                <dl className="mt-6 grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-2xl border border-clay-line bg-white/80 px-4 py-3 shadow-clay-sm">
                        <dt className="text-[11px] text-clay-muted">조회수</dt>
                        <dd className="mt-1 font-medium text-clay-navy">
                            {formatCount(detail.viewCount)}
                        </dd>
                    </div>
                    <div className="rounded-2xl border border-clay-line bg-white/80 px-4 py-3 shadow-clay-sm">
                        <dt className="text-[11px] text-clay-muted">찜 수</dt>
                        <dd className="mt-1 font-medium text-clay-navy">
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
                        onDelete={() => {
                            setDeleteError("");
                            setDeleteOpen(true);
                        }}
                    />
                ) : (
                    <>
                        <Link
                            href={`/sellers/${seller.id}`}
                            className="mt-6 block rounded-2xl border border-clay-line bg-white/90 shadow-clay-sm p-4 shadow-clay-sm transition hover:-translate-y-0.5 hover:border-clay-lavender clay-motion"
                        >
                            <div className="flex items-center gap-3">
                                <Avatar
                                    initial={sellerDisplayName}
                                    imageUrl={sellerDisplayImageUrl}
                                    fallbackImageUrl={seller.imageUrl}
                                />
                                <div>
                                    <p className="text-sm font-medium text-[#29264B]">
                                        {sellerDisplayName}
                                    </p>
                                    <p className="text-xs text-[#6B678A]">
                                        평점 {averageReviewRating(detail.reviews)} · 거래{" "}
                                        {formatCount(seller.sales)} · 후기{" "}
                                        {formatCount(detail.reviewCount)}
                                    </p>
                                </div>
                            </div>
                            <p className="mt-3 text-sm leading-6 text-[#6B678A]">{seller.bio}</p>
                            <p className="mt-2 text-xs text-[#6B678A]">프로필 보기</p>
                        </Link>
                        {reserved ? (
                            <p className="mt-4 text-sm text-[#7A5C00]">
                                예약 중이에요. 판매자에게 먼저 메시지를 남겨 주세요.
                            </p>
                        ) : null}
                        {sold ? (
                            <p className="mt-4 text-sm text-[#6B678A]">판매가 완료된 매물이에요.</p>
                        ) : null}
                        <div className="mt-6 flex flex-wrap gap-2">
                            <Button
                                variant="secondary"
                                onClick={() =>
                                    requireMember(() => {
                                        void (async () => {
                                            const room = await openProductChat();

                                            if (!room) {
                                                return;
                                            }

                                            setActionMessage("해당 상품 채팅방으로 이동합니다.");
                                            router.push(getChatHref(room.id));
                                        })();
                                    })
                                }
                            >
                                1:1 채팅
                            </Button>
                            {sold ? null : (
                                <Button
                                    disabled={purchaseSubmitting}
                                    onClick={() =>
                                        requireMember(() => {
                                            // 예약중이면 구매신청 대신 먼저 메시지 안내 모달을 연다.
                                            if (reserved) {
                                                setReserveChatOpen(true);
                                                return;
                                            }

                                            if (purchaseSubmitting) {
                                                return;
                                            }

                                            // 채팅방 생성 전에 제출 상태를 걸어 연속 클릭을 막는다.
                                            setPurchaseSubmitting(true);

                                            void (async () => {
                                                try {
                                                    const room = await openProductChat();

                                                    if (!room) {
                                                        return;
                                                    }

                                                    if (isChatRoomUuid(room.id)) {
                                                        const buyerNickname = member?.name.trim() ?? "";
                                                        const sellerNickname = (
                                                            isPlaceholderChatPeerName(
                                                                sellerDisplayName,
                                                                seller.id,
                                                            )
                                                                ? "판매자"
                                                                : sellerDisplayName.trim() || "판매자"
                                                        ).slice(0, 30);

                                                        const requested = await requestChatPurchase({
                                                            productId: product.id,
                                                            chatRoomId: room.id,
                                                            buyerNickname,
                                                            sellerNickname,
                                                            productTitle: product.title,
                                                        });

                                                        if (!requested.ok) {
                                                            setActionMessage(requested.message);
                                                            router.push(getChatHref(room.id));
                                                            return;
                                                        }

                                                        if (requested.systemMessageFailed) {
                                                            writePendingChatSystemMessage(room.id, {
                                                                purchaseId: requested.purchaseId,
                                                                systemCode:
                                                                    CHAT_PURCHASE_SYSTEM_CODE.PURCHASE_REQUEST,
                                                                productTitle: product.title,
                                                            });
                                                        }

                                                        setActionMessage(
                                                            requested.systemMessageFailed
                                                                ? requested.notice
                                                                : requested.notice ||
                                                                      "구매신청을 채팅으로 전달했습니다.",
                                                        );
                                                        router.push(getChatHref(room.id));
                                                        return;
                                                    }

                                                    sendPurchaseRequestMessage(room.id, {
                                                        productId: product.id,
                                                        productTitle: product.title,
                                                        productImageUrl: product.imageUrl,
                                                        productPrice: product.price,
                                                    });

                                                    setActionMessage(
                                                        "구매신청을 채팅으로 전달했습니다.",
                                                    );
                                                    router.push(getChatHref(room.id));
                                                } catch {
                                                    setActionMessage(
                                                        "구매 신청에 실패했어요. 다시 시도해 주세요.",
                                                    );
                                                } finally {
                                                    setPurchaseSubmitting(false);
                                                }
                                            })();
                                        })
                                    }
                                >
                                    {purchaseSubmitting ? "구매 신청 중…" : "구매신청하기"}
                                </Button>
                            )}
                        </div>
                        {sold ? null : (
                            <p className="mt-3 text-xs leading-5 text-[#6B678A]">
                                구매신청은 채팅으로 전달됩니다. 실채팅에서는 구매 신청 후 판매
                                승인·거절 카드가 이어집니다. 목업 채팅방에서는 승인·결제
                                프로토타입을 이어서 확인할 수 있어요.
                            </p>
                        )}
                        {actionMessage ? (
                            <p className="mt-3 text-sm text-[#29264B]">{actionMessage}</p>
                        ) : null}
                        <div className="mt-3 flex gap-4">
                            <button
                                type="button"
                                onClick={() => requireMember(() => toggleProductWish(product.id))}
                                className="text-sm text-[#6B678A] underline-offset-4 hover:underline"
                            >
                                {wished ? "찜 해제" : "찜하기"}
                            </button>
                            <button
                                type="button"
                                onClick={() => requireMember(() => setReportOpen(true))}
                                className="text-sm text-[#6B678A] underline-offset-4 hover:underline"
                            >
                                신고
                            </button>
                        </div>
                        {reported ? (
                            <p className="mt-3 text-sm text-[#29264B]">신고를 접수했습니다.</p>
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
                    message={
                        deleting
                            ? "상품을 삭제하는 중이에요."
                            : deleteError !== ""
                              ? deleteError
                              : "상품을 삭제하시겠습니까?"
                    }
                    cancelLabel="취소"
                    confirmLabel={deleting ? "삭제 중..." : "확인"}
                    onCancel={() => {
                        if (deleting) {
                            return;
                        }

                        setDeleteOpen(false);
                        setDeleteError("");
                    }}
                    onConfirm={() => {
                        if (deleting) {
                            return;
                        }

                        void (async () => {
                            setDeleting(true);
                            setDeleteError("");

                            try {
                                const deleted = await deleteProduct(product.id);

                                if (!deleted.ok) {
                                    setDeleteError(deleted.message);
                                    return;
                                }

                                setDeleteOpen(false);
                                router.push(
                                    member?.memberId ? `/sellers/${member.memberId}` : "/mypage",
                                );
                            } catch (error) {
                                setDeleteError(
                                    error instanceof Error && error.message.trim() !== ""
                                        ? error.message.trim()
                                        : "상품 삭제에 실패했어요. 잠시 후 다시 시도해 주세요.",
                                );
                            } finally {
                                setDeleting(false);
                            }
                        })();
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

                        void (async () => {
                            const room = await openProductChat();

                            if (!room) {
                                return;
                            }

                            setActionMessage("해당 상품 채팅방으로 이동합니다.");
                            router.push(getChatHref(room.id));
                        })();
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
