import type { ShippingAddress } from "@/features/address/model/ShippingAddress";

export const PAYMENT_METHOD = {
    CARD: "card",
    MOBILE: "mobile",
    PAYPAL: "paypal",
    APPLE_PAY: "apple_pay",
    GOOGLE_PAY: "google_pay",
} as const;

export type PaymentMethod = (typeof PAYMENT_METHOD)[keyof typeof PAYMENT_METHOD];

export const PAYMENT_METHOD_OPTIONS: ReadonlyArray<{
    value: PaymentMethod;
    label: string;
}> = [
    { value: PAYMENT_METHOD.CARD, label: "신용/체크카드" },
    { value: PAYMENT_METHOD.MOBILE, label: "휴대폰 결제" },
    { value: PAYMENT_METHOD.PAYPAL, label: "PayPal" },
    { value: PAYMENT_METHOD.APPLE_PAY, label: "Apple Pay" },
    { value: PAYMENT_METHOD.GOOGLE_PAY, label: "Google Pay" },
];

// 요구사항: 일반 10%, Spark VIP 6%. 결제 시점 멤버십을 적용한다.
export const FEE_RATE_DEFAULT = 0.1;
export const FEE_RATE_MEMBERSHIP = 0.06;

export type PaymentCheckoutProduct = {
    id: string;
    title: string;
    imageUrl: string;
    price: number;
};

export type PaymentCheckoutAmount = {
    productAmount: number;
    feeRate: number;
    feeAmount: number;
    payAmount: number;
    membershipApplied: boolean;
};

export type PaymentCheckout = {
    purchaseUuid: string;
    product: PaymentCheckoutProduct;
    addresses: ShippingAddress[];
    defaultAddressId: string;
    customsCode: string;
    amount: PaymentCheckoutAmount;
    roomId?: string;
};

export type PaymentAgreementId = "safetyPay" | "privacy" | "escrow";

export const PAYMENT_AGREEMENTS: ReadonlyArray<{
    id: PaymentAgreementId;
    label: string;
    required: boolean;
}> = [
    { id: "safetyPay", label: "안전결제 이용약관 동의 (필수)", required: true },
    { id: "privacy", label: "개인정보 제3자 제공 동의 (필수)", required: true },
    { id: "escrow", label: "구매확정 전 에스크로 보관 안내 동의 (필수)", required: true },
];

export function getPaymentCheckoutHref(purchaseUuid: string): string {
    return `/payments/checkout/${encodeURIComponent(purchaseUuid)}`;
}

export function calcPaymentAmount(
    productAmount: number,
    membershipApplied: boolean,
): PaymentCheckoutAmount {
    const feeRate = membershipApplied ? FEE_RATE_MEMBERSHIP : FEE_RATE_DEFAULT;
    // 구매자 결제액은 상품가. 수수료는 판매자 정산에서 차감되며 결제 시점 멤버십 요율을 표시한다.
    const feeAmount = Math.round(productAmount * feeRate * 100) / 100;

    return {
        productAmount,
        feeRate,
        feeAmount,
        payAmount: productAmount,
        membershipApplied,
    };
}

export function formatFeeRate(rate: number): string {
    return `${Math.round(rate * 100)}%`;
}

// 통관번호는 선택 입력이다. 비어 있으면 통과하고, 값이 있을 때만 형식을 검사한다.
export function validateCustomsCode(value: string): string | undefined {
    const trimmed = value.trim();

    if (trimmed === "") {
        return undefined;
    }

    if (!/^[A-Za-z0-9-]{8,20}$/.test(trimmed)) {
        return "통관번호 형식을 확인해 주세요.";
    }

    return undefined;
}

export function areRequiredAgreementsChecked(
    checked: Readonly<Record<PaymentAgreementId, boolean>>,
): boolean {
    return PAYMENT_AGREEMENTS.filter((item) => item.required).every((item) => checked[item.id]);
}
