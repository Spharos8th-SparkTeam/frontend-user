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

export function getReceivedReviewList(isLoggedIn: boolean): ReceivedReview[] {
    // 비회원이면 비운다. 목업 단계는 로그인 회원에게 받은 리뷰 샘플을 보여 주고,
    // API 연동 후에는 서버가 내 상점 리뷰만 내려준다.
    if (!isLoggedIn) {
        return [];
    }

    return [...RECEIVED_REVIEW_LIST].sort(compareReceivedReviewNewest);
}

export function getReceivedReviewPage(
    isLoggedIn: boolean,
    visibleCount: number,
): ReceivedReviewPage {
    const all = getReceivedReviewList(isLoggedIn);
    const safeCount = Math.max(RECEIVED_REVIEW_PAGE_SIZE, visibleCount);
    const items = all.slice(0, safeCount);

    return {
        items,
        total: all.length,
        hasMore: items.length < all.length,
    };
}
