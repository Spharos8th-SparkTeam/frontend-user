"use client";

import Image from "next/image";
import Link from "@/components/atoms/AppLink";
import { Text } from "@/components/atoms/Text";
import {
    formatReviewStarLabel,
    isLinkableProductId,
    type ReceivedReview,
} from "@/features/review/model/ReceivedReview";

type ReceivedReviewListProps = {
    items: ReceivedReview[];
    emptyLabel: string;
    sentinelRef?: (node: HTMLDivElement | null) => void;
    hasMore?: boolean;
};

export function ReceivedReviewList({
    items,
    emptyLabel,
    sentinelRef,
    hasMore = false,
}: ReceivedReviewListProps) {
    if (items.length === 0) {
        return (
            <div className="rounded-2xl border border-dashed border-clay-line bg-white px-5 py-10 text-center text-sm text-[#6f6a63]">
                <Text variant="caption" className="text-sm tracking-normal text-clay-muted">
                    {emptyLabel}
                </Text>
            </div>
        );
    }

    return (
        <>
            <ul className="flex flex-col gap-3">
                {items.map((review) => {
                    const productHref = isLinkableProductId(review.productId)
                        ? `/products/${review.productId}`
                        : undefined;

                    return (
                        <li
                            key={review.id}
                            className="rounded-2xl border border-clay-line bg-white px-3 py-3 text-sm shadow-clay-sm sm:px-4"
                        >
                            <div className="flex gap-3">
                                {productHref ? (
                                    <Link
                                        href={productHref}
                                        aria-label={review.productTitle}
                                        className="relative block h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F7F4FF] ring-1 ring-clay-line"
                                    >
                                        <Image
                                            src={review.productImageUrl}
                                            alt=""
                                            fill
                                            sizes="80px"
                                            className="object-cover"
                                            unoptimized
                                        />
                                    </Link>
                                ) : (
                                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F7F4FF] ring-1 ring-clay-line">
                                        <Image
                                            src={review.productImageUrl}
                                            alt=""
                                            fill
                                            sizes="80px"
                                            className="object-cover"
                                            unoptimized
                                        />
                                    </div>
                                )}
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <p className="text-xs text-[#6f6a63]">{review.buyerName}</p>
                                        <span
                                            className="text-sm tracking-tight text-[#8c4a32]"
                                            aria-label={`별점 ${review.rating}`}
                                        >
                                            {formatReviewStarLabel(review.rating)}
                                        </span>
                                        <time className="text-xs text-[#6f6a63]">
                                            {review.createdAt}
                                        </time>
                                    </div>
                                    {productHref ? (
                                        <Link
                                            href={productHref}
                                            className="mt-1 block truncate text-xs font-medium text-clay-navy underline-offset-4 hover:underline"
                                        >
                                            {review.productTitle}
                                        </Link>
                                    ) : (
                                        <p className="mt-1 truncate text-xs font-medium text-clay-navy">
                                            {review.productTitle}
                                        </p>
                                    )}
                                    {review.text ? (
                                        <p className="mt-1 leading-6 text-[#4A4668]">{review.text}</p>
                                    ) : null}
                                    <p className="mt-1 text-xs text-[#6f6a63]">
                                        사진·동영상 보관 만료 {review.mediaExpiresAt}
                                    </p>
                                </div>
                            </div>
                        </li>
                    );
                })}
            </ul>
            {hasMore ? (
                <div
                    ref={sentinelRef}
                    className="flex justify-center py-4 text-xs text-[#6f6a63]"
                    aria-hidden
                >
                    더 불러오는 중…
                </div>
            ) : null}
        </>
    );
}
