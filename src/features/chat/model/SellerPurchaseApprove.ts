export const SELLER_FEE_RATE_DEFAULT = 0.1;
export const SELLER_FEE_RATE_MEMBERSHIP = 0.06;

export type SellerPayoutSummary = {
    productAmount: number;
    feeRate: number;
    feeAmount: number;
    payoutAmount: number;
    membershipApplied: boolean;
};

export type SellerPurchaseApproveSelection = {
    purchaseId: string;
    roomId: string;
    addressId: string;
    accountId: string;
    productAmount: number;
    feeRate: number;
    feeAmount: number;
    payoutAmount: number;
};

const APPROVE_SELECTION_KEY = "respark-seller-approve-selections";

export function calcSellerPayout(
    productAmount: number,
    membershipApplied: boolean,
): SellerPayoutSummary {
    const feeRate = membershipApplied ? SELLER_FEE_RATE_MEMBERSHIP : SELLER_FEE_RATE_DEFAULT;
    const feeAmount = Math.round(productAmount * feeRate * 100) / 100;

    return {
        productAmount,
        feeRate,
        feeAmount,
        payoutAmount: Math.round((productAmount - feeAmount) * 100) / 100,
        membershipApplied,
    };
}

export function formatSellerFeeRate(rate: number): string {
    return `${Math.round(rate * 100)}%`;
}

// API 연동 전: 승인 시 선택한 발송지·정산 계좌를 남겨 둔다.
export function recordSellerPurchaseApproveSelection(
    selection: SellerPurchaseApproveSelection,
): void {
    if (typeof window === "undefined") {
        return;
    }

    try {
        const raw = window.localStorage.getItem(APPROVE_SELECTION_KEY);
        const map = raw ? (JSON.parse(raw) as Record<string, SellerPurchaseApproveSelection>) : {};
        map[selection.purchaseId] = selection;
        window.localStorage.setItem(APPROVE_SELECTION_KEY, JSON.stringify(map));
    } catch {
        // 목업 저장 실패는 승인 흐름을 막지 않는다.
    }
}
