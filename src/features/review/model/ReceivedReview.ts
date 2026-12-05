export type ReceivedReview = {
    id: string;
    sellerId: string;
    productId: string;
    productTitle: string;
    productImageUrl: string;
    buyerName: string;
    rating: number;
    text: string;
    createdAt: string;
    // 요구사항: 리뷰 미디어는 3개월 보관
    mediaExpiresAt: string;
};

export const RECEIVED_REVIEW_PAGE_SIZE = 20;
export const RECEIVED_REVIEW_HREF = "/mypage/reviews";

export function getAverageReviewRating(reviews: ReceivedReview[]): number {
    if (reviews.length === 0) {
        return 0;
    }

    const total = reviews.reduce((sum, review) => sum + review.rating, 0);

    return total / reviews.length;
}

export function formatAverageReviewRating(reviews: ReceivedReview[]): string {
    return getAverageReviewRating(reviews).toFixed(1);
}

export function formatReviewStarLabel(rating: number): string {
    const safe = Math.max(0, Math.min(5, Math.round(rating)));

    return `${"★".repeat(safe)}${"☆".repeat(5 - safe)}`;
}

export function compareReceivedReviewNewest(left: ReceivedReview, right: ReceivedReview): number {
    return right.createdAt.localeCompare(left.createdAt);
}
