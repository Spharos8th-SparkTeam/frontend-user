export type MyPageSummary = {
    purchaseCount: number;
    saleCount: number;
};

export type MyPageSummaryResult =
    { ok: true; summary: MyPageSummary } | { ok: false; message: string; expired: boolean };

// 로그인 전 화면은 건수를 모두 0으로 보여 주기 위해 따로 둔다.
export const EMPTY_MY_PAGE_SUMMARY: MyPageSummary = {
    purchaseCount: 0,
    saleCount: 0,
};
