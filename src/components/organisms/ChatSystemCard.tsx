"use client";

import { Button } from "@/components/atoms/Button";
import { canOpenChatPurchaseCheckout } from "@/features/chat/api/GetChatList";
import {
    CHAT_PURCHASE_PHASE,
    CHAT_SYSTEM_CODE,
    canShowPaymentAction,
    canShowPurchaseActions,
    type ChatMessage,
    type ChatRole,
} from "@/features/chat/model/Chat";
import { getPaymentCheckoutHref } from "@/features/payment/model/PaymentCheckout";

type ChatSystemCardProps = {
    message: ChatMessage;
    myRole: ChatRole;
    onApprove: () => void;
    onReject: () => void;
};

function systemCardEyebrow(message: ChatMessage): string {
    switch (message.systemCode) {
        case CHAT_SYSTEM_CODE.PURCHASE_REQUEST:
            return "구매 신청";
        case CHAT_SYSTEM_CODE.PAYMENT_REQUEST:
            return "결제 요청";
        case CHAT_SYSTEM_CODE.PURCHASE_REJECTED:
            return "구매 거절";
        case CHAT_SYSTEM_CODE.PAYMENT_COMPLETED:
            return "결제 완료";
        case CHAT_SYSTEM_CODE.EXTERNAL_PAYMENT_WARNING:
            return "외부 결제 안내";
        case CHAT_SYSTEM_CODE.PERSONAL_INFO_WARNING:
            return "개인정보 안내";
        default:
            return "안내";
    }
}

export function ChatSystemCard({ message, myRole, onApprove, onReject }: ChatSystemCardProps) {
    const showActions = canShowPurchaseActions(message, myRole);
    const showPayment = canShowPaymentAction(message, myRole);
    const purchaseId = message.purchaseId?.trim() ?? "";
    const canOpenCheckout = showPayment && canOpenChatPurchaseCheckout(purchaseId);
    const paymentDone =
        message.systemCode === CHAT_SYSTEM_CODE.PAYMENT_REQUEST &&
        message.purchasePhase === CHAT_PURCHASE_PHASE.PAID;

    return (
        <div className="mx-auto w-full max-w-md rounded-2xl border border-clay-line bg-white/80 px-4 py-4">
            <p className="text-xs font-semibold tracking-[0.08em] text-[#6f6a63]">
                {systemCardEyebrow(message)}
            </p>
            <p className="mt-2 text-sm leading-6 text-[#1c1917]">{message.content}</p>
            {message.systemCode === CHAT_SYSTEM_CODE.PURCHASE_REQUEST &&
            myRole === "buyer" &&
            message.purchasePhase === "AWAITING_ACCEPT" ? (
                <p className="mt-3 text-xs text-[#7A5C00]">판매자 승인 대기 중이에요.</p>
            ) : null}
            {paymentDone ? (
                <p className="mt-3 text-xs text-[#2F6B3A]">결제가 완료된 요청이에요.</p>
            ) : null}
            {showActions ? (
                <div className="mt-4 flex flex-wrap gap-2">
                    <Button variant="secondary" className="flex-1" onClick={onReject}>
                        구매 신청 거절
                    </Button>
                    <Button variant="accent" className="flex-1" onClick={onApprove}>
                        구매 신청 승인
                    </Button>
                </div>
            ) : null}
            {showPayment && canOpenCheckout ? (
                <div className="mt-4">
                    <Button
                        variant="accent"
                        className="w-full"
                        href={getPaymentCheckoutHref(purchaseId)}
                    >
                        결제하기
                    </Button>
                </div>
            ) : null}
            {showPayment && !canOpenCheckout ? (
                <p className="mt-3 text-xs leading-5 text-[#8c4a32]">
                    이 구매의 상품 정보를 확인할 수 없어요. 판매자에게 재승인을 요청해 주세요.
                </p>
            ) : null}
            <p className="mt-3 text-[11px] text-[#6f6a63]">{message.createdAt}</p>
        </div>
    );
}
