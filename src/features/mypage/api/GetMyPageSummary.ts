export type MyPageSummary = {
    purchaseCount: number;
    saleCount: number;
};

// 로그인 전 화면은 건수를 모두 0으로 보여 주기 위해 따로 둔다.
export const EMPTY_MY_PAGE_SUMMARY: MyPageSummary = {
    purchaseCount: 0,
    saleCount: 0,
};

// TODO: 주문 서비스 API가 열리면 구매·판매 건수 조회로 교체
export function getMyPageSummary(): MyPageSummary {
    return {
        purchaseCount: 2,
        saleCount: 4,
    };
}
