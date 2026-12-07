"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChatTradeRoleToggle } from "@/components/molecules/ChatTradeRoleToggle";
import { ConfirmDialog } from "@/components/organisms/ConfirmDialog";
import { ChatRoomList } from "@/components/organisms/ChatRoomList";
import { ChatThread } from "@/components/organisms/ChatThread";
import {
    SellerPurchaseApproveDialog,
    type SellerPurchaseApproveConfirm,
} from "@/components/organisms/SellerPurchaseApproveDialog";
import { ChatTemplate } from "@/components/templates/ChatTemplate";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import {
    getChatMessages,
    getChatRoomById,
    getChatRoomList,
    getSimulatedChatTradeRole,
    leaveChatRoom,
    markChatRoomAsRead,
    sendChatMessage,
    sendPurchaseRequestMessage,
    setSimulatedChatTradeRole,
    translateChatMessage,
    updatePurchasePhase,
    useChatStoreSnapshot,
} from "@/features/chat/api/GetChatList";
import {
    CHAT_MEDIA_MAX,
    CHAT_PURCHASE_PHASE,
    CHAT_ROLE,
    CHAT_RATE_LIMIT_COUNT,
    CHAT_RATE_LIMIT_FREEZE_MS,
    CHAT_RATE_LIMIT_WINDOW_MS,
    getChatHref,
    isAllowedChatMedia,
    toChatAttachmentKind,
    type ChatAttachment,
    type ChatMessage,
} from "@/features/chat/model/Chat";
import { recordSellerPurchaseApproveSelection } from "@/features/chat/model/SellerPurchaseApprove";
import {
    useChatRoomSubscription,
    useChatWebSocketSession,
} from "@/features/chat/model/ChatWebSocketSession";

type ChatPageProps = {
    roomId?: string;
};

export function ChatPage({ roomId }: ChatPageProps) {
    // roomId가 바뀌면 입력·번역 상태를 초기화한다.
    return <ChatPageSession key={roomId ?? "empty"} roomId={roomId} />;
}

function readMemberScope(member: { memberId?: string; email: string } | null): string {
    if (!member) {
        return "guest";
    }

    if (member.memberId && member.memberId.trim() !== "") {
        return member.memberId.trim();
    }

    return member.email.trim() || "guest";
}

function ChatPageSession({ roomId }: ChatPageProps) {
    const router = useRouter();
    const { member } = useMemberSession();
    const { sendRoomMessage } = useChatWebSocketSession();
    const memberScope = readMemberScope(member);
    const memberId = member?.memberId?.trim() ?? "";
    const chatStoreSnapshot = useChatStoreSnapshot();
    const [draft, setDraft] = useState("");
    const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
    const [translatedIds, setTranslatedIds] = useState<Set<string>>(new Set());
    const [messageOverrides, setMessageOverrides] = useState<Record<string, ChatMessage[]>>({});
    const [notice, setNotice] = useState("");
    const [freezeUntil, setFreezeUntil] = useState(0);
    const [leaveOpen, setLeaveOpen] = useState(false);
    const [approveTarget, setApproveTarget] = useState<ChatMessage | null>(null);
    const [approveSubmitting, setApproveSubmitting] = useState(false);
    const [clockTick, setClockTick] = useState(0);
    const sendTimesRef = useRef<number[]>([]);
    const freezeTimerRef = useRef<number | null>(null);

    // 방 메시지 구독. 수신 스키마가 확정되면 스레드 반영으로 교체한다.
    useChatRoomSubscription(roomId, () => undefined);

    useEffect(() => {
        // 다른 탭의 저장소 변경을 목록·스레드에 바로 반영한다.
        setMessageOverrides({});
    }, [chatStoreSnapshot]);

    useEffect(() => {
        if (!roomId || typeof window === "undefined") {
            return;
        }

        markChatRoomAsRead(roomId);
    }, [roomId, chatStoreSnapshot]);

    useEffect(() => {
        return () => {
            if (freezeTimerRef.current !== null) {
                window.clearInterval(freezeTimerRef.current);
                freezeTimerRef.current = null;
            }
        };
    }, []);

    const rooms = useMemo(() => {
        void chatStoreSnapshot;

        if (typeof window === "undefined") {
            return [];
        }

        return getChatRoomList(roomId);
    }, [chatStoreSnapshot, roomId]);

    const activeRoom = useMemo(() => {
        void chatStoreSnapshot;

        if (!roomId || typeof window === "undefined") {
            return null;
        }

        return getChatRoomById(roomId);
    }, [roomId, chatStoreSnapshot]);

    const simulatedTradeRole = useMemo(() => {
        void chatStoreSnapshot;

        if (typeof window === "undefined") {
            return null;
        }

        return getSimulatedChatTradeRole();
    }, [chatStoreSnapshot]);

    const messages = useMemo(() => {
        void chatStoreSnapshot;

        if (!roomId || typeof window === "undefined") {
            return [];
        }

        return messageOverrides[roomId] ?? getChatMessages(roomId);
    }, [roomId, chatStoreSnapshot, messageOverrides]);

    const freezeLeftMs = Math.max(0, freezeUntil - clockTick);
    const freezeMessage =
        freezeLeftMs > 0
            ? `메시지를 너무 빠르게 보내 10초 동안 전송이 멈춰 있어요. (${Math.ceil(freezeLeftMs / 1000)}초)`
            : undefined;

    function startFreeze(until: number) {
        setFreezeUntil(until);
        setClockTick(Date.now());

        if (freezeTimerRef.current !== null) {
            window.clearInterval(freezeTimerRef.current);
        }

        freezeTimerRef.current = window.setInterval(() => {
            const current = Date.now();
            setClockTick(current);

            if (current >= until && freezeTimerRef.current !== null) {
                window.clearInterval(freezeTimerRef.current);
                freezeTimerRef.current = null;
                setFreezeUntil(0);
            }
        }, 500);
    }

    function handleAttach(files: FileList | null) {
        if (!files || files.length === 0) {
            return;
        }

        const next: ChatAttachment[] = [];

        for (const file of Array.from(files)) {
            if (!isAllowedChatMedia(file)) {
                setNotice("png, jpg, jpeg, mp4, mov만 첨부할 수 있어요.");
                continue;
            }

            next.push({
                id: `file-${Date.now()}-${file.name}`,
                name: file.name,
                kind: toChatAttachmentKind(file),
            });
        }

        setAttachments((prev) => {
            const merged = [...prev, ...next];

            if (merged.length > CHAT_MEDIA_MAX) {
                setNotice(`채팅 미디어는 최대 ${CHAT_MEDIA_MAX}개까지예요.`);
                return merged.slice(0, CHAT_MEDIA_MAX);
            }

            return merged;
        });
    }

    function handleSend() {
        if (!roomId || Date.now() < freezeUntil) {
            return;
        }

        const content = draft.trim();

        if (!content && attachments.length === 0) {
            return;
        }

        if (/카카오톡|계좌|입금|텔레그램|라인\s*톡/i.test(content)) {
            setNotice(
                "외부결제나 개인정보 전송은 경고 1회가 누적됩니다. Spark 안전결제를 이용해 주세요.",
            );
        }

        const stamp = Date.now();
        const recent = sendTimesRef.current.filter(
            (time) => stamp - time < CHAT_RATE_LIMIT_WINDOW_MS,
        );
        recent.push(stamp);
        sendTimesRef.current = recent;

        if (recent.length >= CHAT_RATE_LIMIT_COUNT) {
            startFreeze(stamp + CHAT_RATE_LIMIT_FREEZE_MS);
            setNotice("1초 안에 5회 전송되어 10초 동안 채팅이 정지됩니다.");
            sendTimesRef.current = [];
            return;
        }

        sendChatMessage(roomId, content, attachments);
        // 목업 저장과 별도로, 채팅 서비스가 정한 STOMP 경로로 실시간 전송을 시도한다.
        sendRoomMessage(roomId, {
            content,
            attachmentNames: attachments.map((item) => item.name),
        });
        setDraft("");
        setAttachments([]);
        setMessageOverrides((prev) => {
            const next = { ...prev };
            delete next[roomId];
            return next;
        });
    }

    function handleToggleTranslate(messageId: string) {
        if (!roomId) {
            return;
        }

        const base = messageOverrides[roomId] ?? getChatMessages(roomId);
        const nextMessages = base.map((message) => {
            if (message.id !== messageId) {
                return message;
            }

            if (message.translatedContent) {
                return message;
            }

            return {
                ...message,
                translatedContent: translateChatMessage(message.content),
            };
        });

        setMessageOverrides((prev) => ({ ...prev, [roomId]: nextMessages }));
        setTranslatedIds((prev) => {
            const next = new Set(prev);

            if (next.has(messageId)) {
                next.delete(messageId);
            } else {
                next.add(messageId);
            }

            return next;
        });
    }

    function handleApprove(message: ChatMessage) {
        if (!roomId || !message.purchaseId) {
            return;
        }

        if (!member || !memberId) {
            setNotice("로그인이 필요해요. 다시 로그인해 주세요.");
            return;
        }

        // 프로토타입: 승인 전에 발송지·정산 계좌를 확인한다.
        setApproveTarget(message);
    }

    function handleApproveConfirm(selection: SellerPurchaseApproveConfirm) {
        if (!roomId || !approveTarget?.purchaseId) {
            return;
        }

        setApproveSubmitting(true);

        // 상태 전환이 성공한 뒤에만 발송지·계좌를 저장해 다른 탭의 실패 승인이 덮어쓰지 않게 한다.
        const next = updatePurchasePhase(
            roomId,
            approveTarget.purchaseId,
            CHAT_PURCHASE_PHASE.ACCEPTED,
        );

        setApproveSubmitting(false);

        if (!next) {
            setNotice("승인할 구매 신청을 찾지 못했어요.");
            setApproveTarget(null);
            return;
        }

        recordSellerPurchaseApproveSelection({
            purchaseId: approveTarget.purchaseId,
            roomId,
            addressId: selection.addressId,
            accountId: selection.accountId,
            productAmount: selection.payout.productAmount,
            feeRate: selection.payout.feeRate,
            payoutAmount: selection.payout.payoutAmount,
        });

        setMessageOverrides((prev) => ({ ...prev, [roomId]: next }));
        setApproveTarget(null);
        setNotice("판매를 승인했어요. 구매자에게 결제 요청을 보냈습니다.");
    }

    function handleReject(message: ChatMessage) {
        if (!roomId || !message.purchaseId) {
            return;
        }

        const next = updatePurchasePhase(
            roomId,
            message.purchaseId,
            CHAT_PURCHASE_PHASE.REJECTED,
        );

        if (!next) {
            return;
        }

        setMessageOverrides((prev) => ({ ...prev, [roomId]: next }));
        setNotice("구매 신청을 거절했어요. 상품은 판매중으로 유지됩니다.");
    }

    function handlePurchaseRequest() {
        if (!roomId || !activeRoom) {
            return;
        }

        sendPurchaseRequestMessage(roomId, {
            productId: activeRoom.productId,
            productTitle: activeRoom.productTitle,
            productImageUrl: activeRoom.productImageUrl,
            productPrice: activeRoom.productPrice,
        });
        setMessageOverrides((prev) => {
            const next = { ...prev };
            delete next[roomId];
            return next;
        });
        setNotice("구매신청을 채팅으로 전달했습니다.");
    }

    function confirmLeave() {
        if (!roomId) {
            return;
        }

        leaveChatRoom(roomId);
        setLeaveOpen(false);
        setNotice("채팅방에서 나갔어요. 대화 목록에서 제거됩니다.");
        setDraft("");
        setAttachments([]);
        setTranslatedIds(new Set());
        router.push(getChatHref());
    }

    return (
        <>
            <ChatTemplate
                roleToggle={
                    <ChatTradeRoleToggle
                        value={simulatedTradeRole}
                        fallbackRole={activeRoom?.myRole ?? CHAT_ROLE.BUYER}
                        onChange={(role) => {
                            setSimulatedChatTradeRole(role);
                            setNotice(
                                role === CHAT_ROLE.SELLER
                                    ? "판매자 역할로 전환했어요. 승인 대기 카드에서 승인을 확인할 수 있어요."
                                    : "구매자 역할로 전환했어요. 구매신청하기를 확인할 수 있어요.",
                            );
                        }}
                    />
                }
                roomList={<ChatRoomList rooms={rooms} activeRoomId={roomId} />}
                thread={
                    <ChatThread
                        room={activeRoom}
                        messages={messages}
                        draft={draft}
                        attachments={attachments}
                        translatedIds={translatedIds}
                        freezeMessage={freezeMessage}
                        notice={notice}
                        onDraftChange={setDraft}
                        onAttach={handleAttach}
                        onRemoveAttachment={(id) =>
                            setAttachments((prev) => prev.filter((file) => file.id !== id))
                        }
                        onSend={handleSend}
                        onToggleTranslate={handleToggleTranslate}
                        onApprove={handleApprove}
                        onReject={handleReject}
                        onPurchaseRequest={handlePurchaseRequest}
                        onReport={() => setNotice("신고를 접수했어요. 목업 안내입니다.")}
                        onLeave={() => setLeaveOpen(true)}
                    />
                }
            />
            {leaveOpen ? (
                <ConfirmDialog
                    message="정말 채팅방에서 나가시겠습니까? 대화 내용이 정리됩니다."
                    cancelLabel="닫기"
                    confirmLabel="나가기"
                    onCancel={() => setLeaveOpen(false)}
                    onConfirm={confirmLeave}
                />
            ) : null}
            {approveTarget && activeRoom && memberId ? (
                <SellerPurchaseApproveDialog
                    memberScope={memberScope}
                    memberId={memberId}
                    productTitle={activeRoom.productTitle}
                    productPrice={activeRoom.productPrice}
                    submitting={approveSubmitting}
                    onClose={() => setApproveTarget(null)}
                    onConfirm={handleApproveConfirm}
                />
            ) : null}
        </>
    );
}
