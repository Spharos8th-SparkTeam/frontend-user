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
    getChatRoom,
    leaveChatRoomApi,
    listChatMessages,
    listChatRooms,
    markChatRoomReadApi,
    sendChatMessageApi,
    translateChatMessageApi,
} from "@/features/chat/api/ChatApi";
import {
    getChatMessages,
    getChatRoomById,
    getChatRoomList,
    getSimulatedChatTradeRole,
    leaveChatRoom,
    markChatRoomAsRead,
    mergeChatMessagesWithTradeOverlay,
    rememberChatRoomForTrade,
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
    type ChatRoom,
} from "@/features/chat/model/Chat";
import { isChatRoomUuid } from "@/features/chat/model/ChatRoomId";
import { recordSellerPurchaseApproveSelection } from "@/features/chat/model/SellerPurchaseApprove";
import { useChatRoomSubscription } from "@/features/chat/model/ChatWebSocketSession";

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
    const [rejectTarget, setRejectTarget] = useState<ChatMessage | null>(null);
    const [approveTarget, setApproveTarget] = useState<ChatMessage | null>(null);
    const [approveSubmitting, setApproveSubmitting] = useState(false);
    const [clockTick, setClockTick] = useState(0);
    const [useApi, setUseApi] = useState(false);
    // 첫 목록 조회가 끝나기 전에는 목업을 보여 주지 않는다.
    const [chatListReady, setChatListReady] = useState(false);
    // fallbackMock=false(인증·권한 실패 등)일 때 목업 목록을 숨긴다.
    const [allowMockFallback, setAllowMockFallback] = useState(false);
    const [apiRooms, setApiRooms] = useState<ChatRoom[]>([]);
    const [apiActiveRoom, setApiActiveRoom] = useState<ChatRoom | null>(null);
    const [apiMessages, setApiMessages] = useState<ChatMessage[]>([]);
    const [apiRefreshKey, setApiRefreshKey] = useState(0);
    const [submitting, setSubmitting] = useState(false);
    const sendTimesRef = useRef<number[]>([]);
    const freezeTimerRef = useRef<number | null>(null);

    // 실채팅 UUID 방만 STOMP 구독한다. 목업 roomId로는 구독하지 않는다.
    const subscribeRoomId =
        useApi && roomId && isChatRoomUuid(roomId) ? roomId : undefined;

    // 방 메시지 구독. 수신 스키마가 확정되면 스레드 반영으로 교체한다.
    const chatSocketStatus = useChatRoomSubscription(subscribeRoomId, (payload) => {
        if (!useApi || !subscribeRoomId || !payload || typeof payload !== "object") {
            return;
        }

        // REST 전송 응답과 동일 필드가 오면 스레드에 붙인다.
        const record = payload as Record<string, unknown>;
        const messageId = typeof record.messageId === "string" ? record.messageId : "";

        if (messageId === "") {
            return;
        }

        setApiRefreshKey((value) => value + 1);
    });
    // 끊김 동안 쌓인 메시지는 푸시만으로는 복구되지 않으므로, 재연결 뒤 REST로 다시 읽는다.
    const sawSocketDisconnectRef = useRef(false);

    useEffect(() => {
        if (!subscribeRoomId) {
            sawSocketDisconnectRef.current = false;
            return;
        }

        if (chatSocketStatus === "disconnected") {
            sawSocketDisconnectRef.current = true;
            return;
        }

        if (chatSocketStatus === "connected" && sawSocketDisconnectRef.current) {
            sawSocketDisconnectRef.current = false;
            setApiRefreshKey((value) => value + 1);
        }
    }, [chatSocketStatus, subscribeRoomId]);

    useEffect(() => {
        // 다른 탭의 저장소 변경을 목록·스레드에 바로 반영한다.
        setMessageOverrides({});
    }, [chatStoreSnapshot]);

    useEffect(() => {
        if (!roomId || typeof window === "undefined" || useApi) {
            return;
        }

        markChatRoomAsRead(roomId);
    }, [roomId, chatStoreSnapshot, useApi]);

    useEffect(() => {
        let cancelled = false;

        void (async () => {
            setChatListReady(false);
            const listed = await listChatRooms();

            if (cancelled) {
                return;
            }

            if (!listed.ok) {
                setUseApi(false);
                setAllowMockFallback(listed.fallbackMock);
                setApiRooms([]);
                setApiActiveRoom(null);
                setApiMessages([]);

                if (!listed.fallbackMock) {
                    setNotice(listed.message);
                }

                setChatListReady(true);
                return;
            }

            // 목업 방 ID(room-seller-...)로 실 API를 치면 500이 난다.
            if (roomId && !isChatRoomUuid(roomId)) {
                setUseApi(false);
                setAllowMockFallback(true);
                setNotice("목업 채팅방입니다. 상품 상세에서 1:1 채팅으로 실제 방을 다시 만들어 주세요.");
                setChatListReady(true);
                return;
            }

            setUseApi(true);
            setAllowMockFallback(false);
            let rooms = listed.rooms;

            if (roomId) {
                const detail = await getChatRoom(roomId);

                if (cancelled) {
                    return;
                }

                if (detail.ok) {
                    const merged = {
                        ...detail.room,
                        lastMessage:
                            rooms.find((item) => item.id === roomId)?.lastMessage ||
                            detail.room.lastMessage,
                        lastMessageAt:
                            rooms.find((item) => item.id === roomId)?.lastMessageAt ||
                            detail.room.lastMessageAt,
                        unreadCount: detail.room.unreadCount,
                    };

                    setApiActiveRoom(merged);
                    rooms = rooms.some((item) => item.id === roomId)
                        ? rooms.map((item) => (item.id === roomId ? merged : item))
                        : [merged, ...rooms];
                } else if (!detail.fallbackMock) {
                    setNotice(detail.message);
                }

                const messageList = await listChatMessages(roomId);

                if (cancelled) {
                    return;
                }

                if (messageList.ok) {
                    setApiMessages(messageList.messages);

                    // 조회에 성공한 뒤에만 읽음 처리해, 못 본 메시지의 미확인이 사라지지 않게 한다.
                    const read = await markChatRoomReadApi(roomId);

                    if (!cancelled && read.ok) {
                        const markRead = (room: ChatRoom): ChatRoom =>
                            room.id === roomId ? { ...room, unreadCount: 0 } : room;

                        rooms = rooms.map(markRead);
                        setApiActiveRoom((current) => (current ? markRead(current) : current));
                    }
                } else if (!messageList.fallbackMock) {
                    setNotice(messageList.message);
                }
            } else {
                setApiActiveRoom(null);
                setApiMessages([]);
            }

            if (!cancelled) {
                setApiRooms(rooms);
                setChatListReady(true);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [member?.memberId, roomId, apiRefreshKey]);

    useEffect(() => {
        return () => {
            if (freezeTimerRef.current !== null) {
                window.clearInterval(freezeTimerRef.current);
                freezeTimerRef.current = null;
            }
        };
    }, []);

    const mockRooms = useMemo(() => {
        void chatStoreSnapshot;

        if (typeof window === "undefined") {
            return [];
        }

        return getChatRoomList(roomId);
    }, [chatStoreSnapshot, roomId]);

    const mockActiveRoom = useMemo(() => {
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

    const mockMessages = useMemo(() => {
        void chatStoreSnapshot;

        if (!roomId || typeof window === "undefined") {
            return [];
        }

        return messageOverrides[roomId] ?? getChatMessages(roomId);
    }, [roomId, chatStoreSnapshot, messageOverrides]);

    const rooms = !chatListReady
        ? []
        : useApi
          ? apiRooms
          : allowMockFallback
            ? mockRooms
            : [];
    const baseActiveRoom = !chatListReady
        ? null
        : useApi
          ? apiActiveRoom
          : allowMockFallback
            ? mockActiveRoom
            : null;
    // 프로토타입: 헤더 역할 전환으로 승인·결제 버튼을 같은 브라우저에서 확인한다.
    const activeRoom = useMemo(() => {
        if (!baseActiveRoom) {
            return null;
        }

        if (!simulatedTradeRole || baseActiveRoom.myRole === simulatedTradeRole) {
            return baseActiveRoom;
        }

        return { ...baseActiveRoom, myRole: simulatedTradeRole };
    }, [baseActiveRoom, simulatedTradeRole]);
    const messages = useMemo(() => {
        void chatStoreSnapshot;

        if (!chatListReady) {
            return [];
        }

        if (useApi && roomId) {
            return mergeChatMessagesWithTradeOverlay(apiMessages, roomId);
        }

        if (allowMockFallback) {
            return mockMessages;
        }

        return [];
    }, [
        allowMockFallback,
        apiMessages,
        chatListReady,
        chatStoreSnapshot,
        mockMessages,
        roomId,
        useApi,
    ]);
    const listLoadingNotice = !chatListReady ? "채팅 목록을 불러오는 중이에요." : "";
    const tradePrototypeNotice =
        useApi && roomId
            ? "구매·승인·결제는 프로토타입입니다. 같은 브라우저에서 역할 전환으로 확인하세요."
            : "";
    const threadNotice = notice || tradePrototypeNotice || listLoadingNotice;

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

    async function handleSend() {
        if (!roomId || Date.now() < freezeUntil || submitting) {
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

        if (useApi) {
            // 실채팅 첨부 업로드(S3 object key) 연동 전에는 텍스트만 전송한다.
            if (attachments.length > 0) {
                setNotice("실채팅 첨부 업로드가 준비되기 전에는 텍스트만 보낼 수 있어요.");
                return;
            }

            const sentDraft = content;
            setSubmitting(true);
            const sent = await sendChatMessageApi({
                chatRoomId: roomId,
                content: sentDraft,
            });
            setSubmitting(false);

            if (!sent.ok) {
                setNotice(sent.message);
                return;
            }

            // 실채팅은 REST 저장만 한다. 서버가 구독자에게 푸시하므로 STOMP SEND는 쓰지 않는다.
            setApiMessages((current) => [...current, sent.message]);
            setApiRefreshKey((value) => value + 1);
            // 대기 중 새로 입력한 초안은 지우지 않는다.
            setDraft((current) => (current.trim() === sentDraft ? "" : current));
            setAttachments([]);
            return;
        }

        sendChatMessage(roomId, content, attachments);
        setDraft("");
        setAttachments([]);
        setMessageOverrides((prev) => {
            const next = { ...prev };
            delete next[roomId];
            return next;
        });
    }

    async function handleToggleTranslate(messageId: string) {
        if (!roomId) {
            return;
        }

        if (useApi) {
            const translated = await translateChatMessageApi({
                messageId,
                targetLanguage: "ko",
            });

            if (!translated.ok) {
                setNotice(translated.message);
                return;
            }

            setApiMessages((current) =>
                current.map((message) =>
                    message.id === messageId
                        ? { ...message, translatedContent: translated.translatedContent }
                        : message,
                ),
            );
            setTranslatedIds((prev) => {
                const next = new Set(prev);
                next.add(messageId);
                return next;
            });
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
        if (!roomId || !approveTarget?.purchaseId || !activeRoom) {
            return;
        }

        setApproveSubmitting(true);
        rememberChatRoomForTrade(activeRoom);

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

        if (!useApi) {
            setMessageOverrides((prev) => ({ ...prev, [roomId]: next }));
        }

        setApproveTarget(null);
        setNotice("판매를 승인했어요. 구매자에게 결제 요청을 보냈습니다.");
    }

    function handleReject(message: ChatMessage) {
        if (!roomId || !message.purchaseId) {
            return;
        }

        setRejectTarget(message);
    }

    function confirmReject() {
        if (!roomId || !rejectTarget?.purchaseId) {
            return;
        }

        if (activeRoom) {
            rememberChatRoomForTrade(activeRoom);
        }

        const next = updatePurchasePhase(
            roomId,
            rejectTarget.purchaseId,
            CHAT_PURCHASE_PHASE.REJECTED,
        );

        setRejectTarget(null);

        if (!next) {
            setNotice("거절할 구매 신청을 찾지 못했어요.");
            return;
        }

        if (!useApi) {
            setMessageOverrides((prev) => ({ ...prev, [roomId]: next }));
        }

        setNotice("구매 신청을 거절했어요. 상품은 판매중으로 유지됩니다.");
    }

    function handlePurchaseRequest() {
        if (!roomId || !activeRoom) {
            return;
        }

        sendPurchaseRequestMessage(
            roomId,
            {
                productId: activeRoom.productId,
                productTitle: activeRoom.productTitle,
                productImageUrl: activeRoom.productImageUrl,
                productPrice: activeRoom.productPrice,
            },
            activeRoom,
        );

        if (!useApi) {
            setMessageOverrides((prev) => {
                const next = { ...prev };
                delete next[roomId];
                return next;
            });
        }

        setNotice(
            useApi
                ? "구매신청을 전달했어요. (프로토타입: 역할 전환으로 판매 승인을 확인할 수 있어요.)"
                : "구매신청을 채팅으로 전달했습니다.",
        );
    }

    async function confirmLeave() {
        if (!roomId) {
            return;
        }

        if (useApi) {
            const left = await leaveChatRoomApi(roomId);

            if (!left.ok) {
                setNotice(left.message);
                setLeaveOpen(false);
                return;
            }
        } else {
            leaveChatRoom(roomId);
        }

        setLeaveOpen(false);
        setNotice("채팅방에서 나갔어요. 대화 목록에서 제거됩니다.");
        setDraft("");
        setAttachments([]);
        setTranslatedIds(new Set());
        setApiRefreshKey((value) => value + 1);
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
                        notice={threadNotice}
                        attachDisabled={useApi}
                        onDraftChange={setDraft}
                        onAttach={handleAttach}
                        onRemoveAttachment={(id) =>
                            setAttachments((prev) => prev.filter((file) => file.id !== id))
                        }
                        onSend={() => {
                            void handleSend();
                        }}
                        onToggleTranslate={(messageId) => {
                            void handleToggleTranslate(messageId);
                        }}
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
                    onConfirm={() => {
                        void confirmLeave();
                    }}
                />
            ) : null}
            {rejectTarget ? (
                <ConfirmDialog
                    message="구매 신청을 거절할까요? 상품은 판매중으로 유지돼요."
                    cancelLabel="닫기"
                    confirmLabel="거절하기"
                    onCancel={() => setRejectTarget(null)}
                    onConfirm={confirmReject}
                />
            ) : null}
            {approveTarget && activeRoom && memberId ? (
                <SellerPurchaseApproveDialog
                    memberScope={memberScope}
                    memberId={memberId}
                    productTitle={
                        approveTarget.purchaseProductTitle?.trim() || activeRoom.productTitle
                    }
                    productPrice={
                        typeof approveTarget.purchaseProductPrice === "number"
                            ? approveTarget.purchaseProductPrice
                            : activeRoom.productPrice
                    }
                    submitting={approveSubmitting}
                    onClose={() => setApproveTarget(null)}
                    onConfirm={handleApproveConfirm}
                />
            ) : null}
        </>
    );
}
