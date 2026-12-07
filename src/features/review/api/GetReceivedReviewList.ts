import receivedReviewsJson from "@/features/review/mocks/ReceivedReviews.json";
import {
    RECEIVED_REVIEW_PAGE_SIZE,
    compareReceivedReviewNewest,
    type ReceivedReview,
} from "@/features/review/model/ReceivedReview";

const RECEIVED_REVIEW_LIST = receivedReviewsJson as ReceivedReview[];

export type ReceivedReviewPage = {
    items: ReceivedReview[];
    total: number;
    hasMore: boolean;
};

export function getReceivedReviewList(memberId: string | undefined): ReceivedReview[] {
    const sellerId = memberId?.trim();

    // 로그인 회원의 memberId와 리뷰 sellerId가 같은 항목만 집계한다.
    if (!sellerId) {
        return [];
    }

    return RECEIVED_REVIEW_LIST.filter((review) => review.sellerId === sellerId).sort(
        compareReceivedReviewNewest,
    );
}

export function getReceivedReviewPage(
    memberId: string | undefined,
    visibleCount: number,
): ReceivedReviewPage {
    const all = getReceivedReviewList(memberId);
    const safeCount = Math.max(RECEIVED_REVIEW_PAGE_SIZE, visibleCount);
    const items = all.slice(0, safeCount);

    return {
        items,
        total: all.length,
        hasMore: items.length < all.length,
    };
}
