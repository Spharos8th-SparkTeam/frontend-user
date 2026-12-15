"use client";

import NextImage from "next/image";
import Link from "@/components/atoms/AppLink";
import { useState } from "react";
import { Badge, type SaleBadgeStatus } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { CHAT_ROLE, type ChatRoom } from "@/features/chat/model/Chat";
import { SALE_STATUS, formatUsd } from "@/features/product/model/Product";

type ChatProductBarProps = {
    room: ChatRoom;
    onPurchaseRequest?: () => void;
};

const STATUS_BADGE: Record<string, SaleBadgeStatus> = {
    [SALE_STATUS.ON_SALE]: "onSale",
    [SALE_STATUS.RESERVED]: "reserved",
    [SALE_STATUS.SOLD]: "sold",
};

function readKnownSaleStatus(status: string): string | null {
    if (
        status === SALE_STATUS.ON_SALE ||
        status === SALE_STATUS.RESERVED ||
        status === SALE_STATUS.SOLD
    ) {
        return status;
    }

    return null;
}

export function ChatProductBar({ room, onPurchaseRequest }: ChatProductBarProps) {
    const [imageFailed, setImageFailed] = useState(false);
    const title = room.productTitle.trim() || "상품";
    const statusLabel = readKnownSaleStatus(room.productStatus.trim());
    const canPurchase =
        room.myRole === CHAT_ROLE.BUYER &&
        Boolean(onPurchaseRequest) &&
        (statusLabel === SALE_STATUS.ON_SALE ||
            statusLabel === SALE_STATUS.RESERVED ||
            // 실채팅 스냅샷에는 판매 상태가 없다. 신청 가능 여부는 구매 API가 판정한다.
            room.productStatus.trim() === "");
    const productHref = room.productId.trim() ? `/products/${room.productId}` : "/";
    const showImage = Boolean(room.productImageUrl.trim()) && !imageFailed;

    return (
        <div className="flex items-center gap-3 rounded-2xl border border-clay-line bg-white/90 px-3 py-3 shadow-clay-sm">
            <Link href={productHref} className="flex min-w-0 flex-1 items-center gap-3">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[12px] bg-[#FFF0E8]">
                    {showImage ? (
                        <NextImage
                            src={room.productImageUrl}
                            alt={title}
                            fill
                            sizes="56px"
                            className="object-cover"
                            unoptimized
                            onError={() => setImageFailed(true)}
                        />
                    ) : (
                        <span className="flex h-full w-full items-center justify-center text-[10px] text-[#6f6a63]">
                            이미지 없음
                        </span>
                    )}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#1c1917]">{title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                        {room.productPrice != null ? (
                            <p className="text-sm font-medium text-[#1c1917]">
                                {formatUsd(room.productPrice)}
                            </p>
                        ) : null}
                        {statusLabel ? (
                            <Badge
                                kind="status"
                                status={STATUS_BADGE[statusLabel]}
                                label={statusLabel}
                            />
                        ) : null}
                    </div>
                </div>
            </Link>
            {canPurchase ? (
                <Button variant="accent" className="shrink-0 text-xs" onClick={onPurchaseRequest}>
                    구매신청하기
                </Button>
            ) : null}
        </div>
    );
}
