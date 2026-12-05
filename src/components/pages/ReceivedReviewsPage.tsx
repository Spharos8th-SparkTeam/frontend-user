"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ReceivedReviewList } from "@/components/organisms/ReceivedReviewList";
import { ReceivedReviewsTemplate } from "@/components/templates/ReceivedReviewsTemplate";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import {
    getReceivedReviewList,
    getReceivedReviewPage,
} from "@/features/review/api/GetReceivedReviewList";
import {
    RECEIVED_REVIEW_HREF,
    RECEIVED_REVIEW_PAGE_SIZE,
    formatAverageReviewRating,
} from "@/features/review/model/ReceivedReview";

export function ReceivedReviewsPage() {
    const router = useRouter();
    const { member } = useMemberSession();
    const isLoggedIn = Boolean(member);
    const [visibleCount, setVisibleCount] = useState(RECEIVED_REVIEW_PAGE_SIZE);
    const [sentinelNode, setSentinelNode] = useState<HTMLDivElement | null>(null);

    useEffect(() => {
        if (member) {
            return;
        }

        router.replace(`/login?next=${encodeURIComponent(RECEIVED_REVIEW_HREF)}`);
    }, [member, router]);

    const allReviews = useMemo(() => getReceivedReviewList(isLoggedIn), [isLoggedIn]);
    const page = useMemo(
        () => getReceivedReviewPage(isLoggedIn, visibleCount),
        [isLoggedIn, visibleCount],
    );

    useEffect(() => {
        setVisibleCount(RECEIVED_REVIEW_PAGE_SIZE);
    }, [isLoggedIn, member?.memberId, member?.email]);

    const loadMore = useCallback(() => {
        setVisibleCount((prev) => prev + RECEIVED_REVIEW_PAGE_SIZE);
    }, []);

    useEffect(() => {
        if (!sentinelNode || !page.hasMore) {
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    loadMore();
                }
            },
            { rootMargin: "120px 0px" },
        );

        observer.observe(sentinelNode);

        return () => observer.disconnect();
    }, [sentinelNode, page.hasMore, loadMore]);

    if (!member) {
        return null;
    }

    const summary =
        allReviews.length === 0
            ? "전체 0개 · 평균 평점 0.0"
            : `전체 ${allReviews.length}개 · 평균 평점 ${formatAverageReviewRating(allReviews)}`;

    return (
        <ReceivedReviewsTemplate
            summary={summary}
            description="내가 받은 후기만 최신순으로 보여 줘요. 내가 쓴 리뷰는 여기에 없어요."
        >
            <ReceivedReviewList
                items={page.items}
                emptyLabel="받은 리뷰가 없어요."
                hasMore={page.hasMore}
                sentinelRef={setSentinelNode}
            />
        </ReceivedReviewsTemplate>
    );
}
