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
import { usePageLocale } from "@/components/templates/MainTemplate";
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
    rememberChatRoomForTrade,
    rememberChatTradeCheckout,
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
import { hydrateChatTradeMessages } from "@/features/chat/api/HydrateChatTradeMessages";
import { isChatRoomUuid } from "@/features/chat/model/ChatRoomId";
import { toChatPurchasePhase } from "@/features/chat/model/ChatTrade";
import { recordSellerPurchaseApproveSelection } from "@/features/chat/model/SellerPurchaseApprove";
import {
    acceptChatTrade,
    rejectChatTrade,
    requestChatTrade,
} from "@/features/order/api/TradeActionApi";
import { formatUsd } from "@/features/product/model/Product";
import { useChatRoomSubscription } from "@/features/chat/model/ChatWebSocketSession";
import { uploadChatMediaFile } from "@/features/media/api/UploadChatMediaFile";
import { MEDIA_UPLOAD_MAX_BYTES } from "@/features/media/model/MediaUpload";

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
    const locale = usePageLocale();
    const { member, clearDisplayMember } = useMemberSession();
    const memberScope = readMemberScope(member);
    const memberId = member?.memberId?.trim() ?? "";
    const chatStoreSnapshot = useChatStoreSnapshot();
    const [draft, setDraft] = useState("");
    const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
    const [translatedIds, setTranslatedIds] = useState<Set<string>>(new Set());
    // 메시지별 마지막 번역 언어. 같은 언어면 API를 다시 치지 않는다.
    const [translatedLanguageById, setTranslatedLanguageById] = useState<Record<string, string>>(
        {},
    );
    const [translatedLocale, setTranslatedLocale] = useState(locale);
    const [translatingMessageId, setTranslatingMessageId] = useState<string>();
    const [messageOverrides, setMessageOverrides] = useState<Record<string, ChatMessage[]>>({});
    const [notice, setNotice] = useState("");
    const [freezeUntil, setFreezeUntil] = useState(0);
    const [leaveOpen, setLeaveOpen] = useState(false);
    const [rejectTarget, setRejectTarget] = useState<ChatMessage | null>(null);
    const [approveTarget, setApproveTarget] = useState<ChatMessage | null>(null);
    const [approveSubmitting, setApproveSubmitting] = useState(false);
    const [rejectSubmitting, setRejectSubmitting] = useState(false);
    const [tradeSubmitting, setTradeSubmitting] = useState(false);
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

    // 헤더 언어가 바뀌면 이전 번역문을 숨기고 원문으로 되돌린다.
    if (translatedLocale !== locale) {
        setTranslatedLocale(locale);
        setTranslatedIds(new Set());
    }
    const sendTimesRef = useRef<number[]>([]);
    const freezeTimerRef = useRef<number | null>(null);

    // 실채팅 UUID 방만 STOMP 구독한다. 목업 roomId로는 구독하지 않는다.
    const subscribeRoomId = useApi && roomId && isChatRoomUuid(roomId) ? roomId : undefined;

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
                setNotice(
                    "목업 채팅방입니다. 상품 상세에서 1:1 채팅으로 실제 방을 다시 만들어 주세요.",
                );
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
                    const hydrated = await hydrateChatTradeMessages(
                        messageList.messages,
                        detail.ok
                            ? {
                                  productId: detail.room.productId,
                                  productTitle: detail.room.productTitle,
                                  productImageUrl: detail.room.productImageUrl,
                                  productPrice: detail.room.productPrice,
                              }
                            : undefined,
                    );

                    if (cancelled) {
                        return;
                    }

                    if (!hydrated.ok) {
                        setApiMessages(messageList.messages);
                        setNotice(hydrated.message);

                        if (hydrated.expired) {
                            clearDisplayMember();
                        }
                    } else {
                        setApiMessages(hydrated.messages);

                        const missingTradePhase = hydrated.messages.some(
                            (message) =>
                                Boolean(message.purchaseId?.trim()) &&
                                Boolean(message.systemCode) &&
                                !message.purchasePhase,
                        );

                        if (missingTradePhase) {
                            setNotice("거래 상태를 불러오지 못했어요. 잠시 후 다시 열어 주세요.");
                        }

                        if (detail.ok) {
                            rememberChatRoomForTrade(detail.room);

                            for (const message of hydrated.messages) {
                                const purchaseId = message.purchaseId?.trim() ?? "";
                                const purchasePhase = message.purchasePhase;

                                if (purchaseId === "" || !purchasePhase) {
                                    continue;
                                }

                                rememberChatTradeCheckout(purchaseId, {
                                    roomId,
                                    productId:
                                        message.purchaseProductId?.trim() || detail.room.productId,
                                    productTitle:
                                        message.purchaseProductTitle?.trim() ||
                                        detail.room.productTitle,
                                    productImageUrl:
                                        message.purchaseProductImageUrl?.trim() ||
                                        detail.room.productImageUrl,
                                    productPrice:
                                        message.purchaseProductPrice ?? detail.room.productPrice,
                                    purchasePhase,
                                });
                            }
                        }
                    }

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
    }, [clearDisplayMember, member?.memberId, roomId, apiRefreshKey]);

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

    const rooms = !chatListReady ? [] : useApi ? apiRooms : allowMockFallback ? mockRooms : [];
    const activeRoom = !chatListReady
        ? null
        : useApi
          ? apiActiveRoom
          : allowMockFallback
            ? mockActiveRoom
            : null;
    const messages = !chatListReady
        ? []
        : useApi
          ? apiMessages
          : allowMockFallback
            ? mockMessages
            : [];
    const listLoadingNotice = !chatListReady ? "채팅 목록을 불러오는 중이에요." : "";
    const threadNotice = notice || listLoadingNotice;
    const roomListEmptyMessage = !chatListReady
        ? "채팅 목록을 불러오는 중이에요."
        : !useApi && !allowMockFallback && notice.trim() !== ""
          ? notice
          : undefined;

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

            if (file.size > MEDIA_UPLOAD_MAX_BYTES) {
                setNotice(
                    `파일은 최대 ${Math.floor(MEDIA_UPLOAD_MAX_BYTES / (1024 * 1024))}MB까지 올릴 수 있어요.`,
                );
                continue;
            }

            next.push({
                id: `file-${Date.now()}-${file.name}-${file.size}`,
                name: file.name,
                kind: toChatAttachmentKind(file),
                file,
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
            const pending = attachments;
            const sentDraft = content;
            setSubmitting(true);

            const mediaKeys: string[] = [];
            const uploadedAttachments = pending.map((attachment) => ({ ...attachment }));

            for (let index = 0; index < uploadedAttachments.length; index += 1) {
                const attachment = uploadedAttachments[index];

                if (attachment.objectKey?.trim()) {
                    mediaKeys.push(attachment.objectKey.trim());
                    continue;
                }

                if (!attachment.file) {
                    setSubmitting(false);
                    setNotice("첨부 파일을 다시 선택해 주세요.");
                    return;
                }

                const uploaded = await uploadChatMediaFile(attachment.file);

                if (!uploaded.ok) {
                    setSubmitting(false);
                    setNotice(uploaded.message);
                    return;
                }

                // 채팅은 mediaKeys에 S3 object key를 넣는다. 재시도 시 같은 키를 재사용한다.
                uploadedAttachments[index] = {
                    ...attachment,
                    objectKey: uploaded.objectKey,
                };
                setAttachments([...uploadedAttachments]);
                mediaKeys.push(uploaded.objectKey);
            }

            const sent = await sendChatMessageApi({
                chatRoomId: roomId,
                content: sentDraft,
                mediaKeys,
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
        if (!roomId || translatingMessageId) {
            return;
        }

        const targetLanguage = locale.trim().toLowerCase() || "ko";
        const currentMessages = useApi
            ? apiMessages
            : (messageOverrides[roomId] ?? getChatMessages(roomId));
        const target = currentMessages.find((message) => message.id === messageId);

        if (!target || target.sender !== "peer") {
            return;
        }

        if (target.content.trim() === "") {
            setNotice("번역할 본문이 없어요. 미디어만 있는 메시지는 번역할 수 없어요.");
            return;
        }

        // 이미 번역 문장을 보고 있으면 원문으로만 되돌린다. API는 다시 호출하지 않는다.
        if (translatedIds.has(messageId)) {
            setTranslatedIds((prev) => {
                const next = new Set(prev);
                next.delete(messageId);
                return next;
            });
            return;
        }

        const cachedLanguage = translatedLanguageById[messageId];
        const hasCachedTranslation =
            Boolean(target.translatedContent) && cachedLanguage === targetLanguage;

        if (useApi && !hasCachedTranslation) {
            setTranslatingMessageId(messageId);
            setNotice("");

            try {
                // backend-chat Google Cloud Translation. targetLanguage는 화면 언어(LocaleId).
                const translated = await translateChatMessageApi({
                    messageId,
                    targetLanguage,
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
                setTranslatedLanguageById((prev) => ({
                    ...prev,
                    [messageId]: translated.targetLanguage,
                }));
                setTranslatedIds((prev) => {
                    const next = new Set(prev);
                    next.add(messageId);
                    return next;
                });
            } finally {
                setTranslatingMessageId(undefined);
            }

            return;
        }

        if (useApi && hasCachedTranslation) {
            setTranslatedIds((prev) => {
                const next = new Set(prev);
                next.add(messageId);
                return next;
            });
            return;
        }

        const nextMessages = currentMessages.map((message) => {
            if (message.id !== messageId) {
                return message;
            }

            if (message.translatedContent && cachedLanguage === targetLanguage) {
                return message;
            }

            return {
                ...message,
                translatedContent: translateChatMessage(message.content),
            };
        });

        setMessageOverrides((prev) => ({ ...prev, [roomId]: nextMessages }));
        setTranslatedLanguageById((prev) => ({ ...prev, [messageId]: targetLanguage }));
        setTranslatedIds((prev) => {
            const next = new Set(prev);
            next.add(messageId);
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

        // 승인 전에 발송지·정산 계좌를 확인한다.
        setApproveTarget(message);
    }

    async function handleApproveConfirm(selection: SellerPurchaseApproveConfirm) {
        if (!roomId || !approveTarget?.purchaseId || !activeRoom) {
            return;
        }

        if (useApi || isChatRoomUuid(roomId)) {
            setApproveSubmitting(true);
            setNotice("");

            const accepted = await acceptChatTrade(approveTarget.purchaseId, selection.addressId);

            setApproveSubmitting(false);

            if (!accepted.ok) {
                if (accepted.expired) {
                    clearDisplayMember();
                }

                // 실패해도 승인 창을 유지해 같은 발송지로 다시 시도할 수 있게 한다.
                setNotice(accepted.message);
                return;
            }

            const purchasePhase = toChatPurchasePhase(accepted.result.phase);
            const productPrice =
                accepted.result.productPriceAmount ??
                approveTarget.purchaseProductPrice ??
                activeRoom.productPrice;

            rememberChatRoomForTrade(activeRoom);
            rememberChatTradeCheckout(accepted.result.tradeId, {
                roomId,
                productId: approveTarget.purchaseProductId?.trim() || activeRoom.productId,
                productTitle: approveTarget.purchaseProductTitle?.trim() || activeRoom.productTitle,
                productImageUrl:
                    approveTarget.purchaseProductImageUrl?.trim() || activeRoom.productImageUrl,
                productPrice,
                purchasePhase: purchasePhase ?? "ACCEPTED",
                feeRatePercent: accepted.result.feeRatePercent,
                feeAmount: accepted.result.feeAmount,
                netAmount: accepted.result.netAmount,
            });
            recordSellerPurchaseApproveSelection({
                purchaseId: accepted.result.tradeId,
                roomId,
                addressId: selection.addressId,
                accountId: selection.accountId,
                productAmount: accepted.result.productPriceAmount ?? selection.payout.productAmount,
                feeRate:
                    accepted.result.feeRatePercent !== undefined
                        ? accepted.result.feeRatePercent / 100
                        : selection.payout.feeRate,
                feeAmount: accepted.result.feeAmount ?? selection.payout.feeAmount,
                payoutAmount: accepted.result.netAmount ?? selection.payout.payoutAmount,
            });

            setApproveTarget(null);
            setApiRefreshKey((value) => value + 1);
            window.setTimeout(() => {
                setApiRefreshKey((value) => value + 1);
            }, 800);
            setNotice(
                accepted.result.feeAmount !== undefined && accepted.result.netAmount !== undefined
                    ? `판매를 승인했어요. 수수료 ${formatUsd(accepted.result.feeAmount)} · 실수령 예상 ${formatUsd(accepted.result.netAmount)}.`
                    : accepted.result.netAmount !== undefined
                      ? `판매를 승인했어요. 실수령 예상 ${formatUsd(accepted.result.netAmount)}.`
                      : accepted.result.message || "판매를 승인했어요.",
            );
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
            feeAmount: selection.payout.feeAmount,
            payoutAmount: selection.payout.payoutAmount,
        });

        setMessageOverrides((prev) => ({ ...prev, [roomId]: next }));
        setApproveTarget(null);
        setNotice("판매를 승인했어요. 목업 방에서 결제 요청 카드를 확인할 수 있어요.");
    }

    function handleReject(message: ChatMessage) {
        if (!roomId || !message.purchaseId) {
            return;
        }

        setRejectTarget(message);
    }

    async function confirmReject() {
        if (!roomId || !rejectTarget?.purchaseId || rejectSubmitting) {
            return;
        }

        if (useApi || isChatRoomUuid(roomId)) {
            setRejectSubmitting(true);
            setNotice("");

            const rejected = await rejectChatTrade(rejectTarget.purchaseId);

            setRejectSubmitting(false);

            if (!rejected.ok) {
                if (rejected.expired) {
                    clearDisplayMember();
                }

                // 실패해도 거절 확인 창을 유지해 다시 시도할 수 있게 한다.
                setNotice(rejected.message);
                return;
            }

            setRejectTarget(null);
            setApiRefreshKey((value) => value + 1);
            window.setTimeout(() => {
                setApiRefreshKey((value) => value + 1);
            }, 800);
            setNotice(
                rejected.result.message || "구매 신청을 거절했어요. 상품은 판매중으로 유지됩니다.",
            );
            return;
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

        setMessageOverrides((prev) => ({ ...prev, [roomId]: next }));
        setNotice("구매 신청을 거절했어요. 상품은 판매중으로 유지됩니다.");
    }

    async function handlePurchaseRequest() {
        if (!roomId || !activeRoom || tradeSubmitting) {
            return;
        }

        if (useApi || isChatRoomUuid(roomId)) {
            if (!member) {
                setNotice("로그인이 필요해요. 다시 로그인해 주세요.");
                return;
            }

            setTradeSubmitting(true);
            setNotice("");

            const requested = await requestChatTrade({
                productId: activeRoom.productId,
                chatRoomId: roomId,
                buyerNickname: member.name,
                sellerNickname: activeRoom.peerName,
            });

            setTradeSubmitting(false);

            if (!requested.ok) {
                if (requested.expired) {
                    clearDisplayMember();
                }

                setNotice(requested.message);
                return;
            }

            rememberChatRoomForTrade(activeRoom);
            rememberChatTradeCheckout(requested.result.tradeId, {
                roomId,
                productId: activeRoom.productId,
                productTitle: activeRoom.productTitle,
                productImageUrl: activeRoom.productImageUrl,
                productPrice: activeRoom.productPrice,
                purchasePhase: toChatPurchasePhase(requested.result.phase) ?? "AWAITING_ACCEPT",
            });
            setApiRefreshKey((value) => value + 1);
            window.setTimeout(() => {
                setApiRefreshKey((value) => value + 1);
            }, 800);
            setNotice(requested.result.message || "구매신청을 채팅으로 전달했습니다.");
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
                    // 실채팅 myRole은 API 값을 쓰고, 역할 전환은 목업 방에만 둔다.
                    !useApi && allowMockFallback ? (
                        <ChatTradeRoleToggle
                            value={simulatedTradeRole}
                            fallbackRole={activeRoom?.myRole ?? CHAT_ROLE.BUYER}
                            onChange={(role) => {
                                setSimulatedChatTradeRole(role);
                                setNotice(
                                    role === CHAT_ROLE.SELLER
                                        ? "목업 판매자 역할로 전환했어요. 승인 대기 카드에서 승인을 확인할 수 있어요."
                                        : "목업 구매자 역할로 전환했어요. 구매신청하기를 확인할 수 있어요.",
                                );
                            }}
                        />
                    ) : null
                }
                roomList={
                    <ChatRoomList
                        rooms={rooms}
                        activeRoomId={roomId}
                        emptyMessage={roomListEmptyMessage}
                    />
                }
                thread={
                    <ChatThread
                        room={activeRoom}
                        messages={messages}
                        draft={draft}
                        attachments={attachments}
                        translatedIds={translatedIds}
                        translatingMessageId={translatingMessageId}
                        freezeMessage={freezeMessage}
                        notice={threadNotice}
                        attachDisabled={false}
                        sending={submitting}
                        purchaseRequesting={tradeSubmitting}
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
                        onPurchaseRequest={() => {
                            void handlePurchaseRequest();
                        }}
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
                    onConfirm={() => {
                        void confirmReject();
                    }}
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
                    onConfirm={(selection) => {
                        void handleApproveConfirm(selection);
                    }}
                />
            ) : null}
        </>
    );
}
