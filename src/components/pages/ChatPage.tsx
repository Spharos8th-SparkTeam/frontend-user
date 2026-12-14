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
import { leaveChatRoomApi, translateChatMessageApi } from "@/features/chat/api/ChatApi";
import {
    getChatRoomClient,
    listChatMessagesClient,
    listChatRoomsClient,
    markChatRoomReadClient,
    sendChatMessageClient,
} from "@/features/chat/api/ChatClientApi";
import { mapChatMessage } from "@/features/chat/model/ChatMessageMap";
import { pickMergedProductPrice } from "@/features/chat/model/ChatProductCard";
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
    type ChatRoom,
} from "@/features/chat/model/Chat";
import { isChatRoomUuid } from "@/features/chat/model/ChatRoomId";
import { recordSellerPurchaseApproveSelection } from "@/features/chat/model/SellerPurchaseApprove";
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

function revokeChatPreviewUrl(url?: string) {
    if (url?.startsWith("blob:")) {
        URL.revokeObjectURL(url);
    }
}

function revokeChatPreviewUrls(attachments: ChatAttachment[]) {
    attachments.forEach((attachment) => revokeChatPreviewUrl(attachment.url));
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
    const { member } = useMemberSession();
    const memberScope = readMemberScope(member);
    const memberId = member?.memberId?.trim() ?? "";
    const chatStoreSnapshot = useChatStoreSnapshot();
    const [draft, setDraft] = useState("");
    const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
    const draftPreviewUrlsRef = useRef(new Set<string>());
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
    const loadedChatIdentityRef = useRef("");

    useEffect(() => {
        const draftPreviewUrls = draftPreviewUrlsRef.current;

        return () => {
            // 초안에 남은 미리보기만 해제한다. 목업 메시지가 쓰는 URL은 전송 때 초안에서 비운다.
            draftPreviewUrls.forEach((url) => revokeChatPreviewUrl(url));
            draftPreviewUrls.clear();
        };
    }, []);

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

        const incoming = mapChatMessage(record, memberId);

        if (!incoming || incoming.roomId !== subscribeRoomId) {
            return;
        }

        setApiMessages((current) =>
            current.some((message) => message.id === incoming.id)
                ? current
                : [...current, incoming],
        );
        setApiRooms((current) =>
            current.map((room) =>
                room.id === subscribeRoomId
                    ? {
                          ...room,
                          lastMessage: incoming.content.trim() || room.lastMessage,
                          lastMessageAt: incoming.createdAt,
                          unreadCount: 0,
                      }
                    : room,
            ),
        );
        setApiActiveRoom((current) =>
            current && current.id === subscribeRoomId
                ? {
                      ...current,
                      lastMessage: incoming.content.trim() || current.lastMessage,
                      lastMessageAt: incoming.createdAt,
                      unreadCount: 0,
                  }
                : current,
        );

        void markChatRoomReadClient(subscribeRoomId);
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
            const loadIdentity = `${member?.memberId ?? ""}:${roomId ?? ""}`;
            const silent = loadedChatIdentityRef.current === loadIdentity;

            if (!silent) {
                setChatListReady(false);
            }

            let listed: Awaited<ReturnType<typeof listChatRoomsClient>>;

            try {
                listed = await listChatRoomsClient();
            } catch {
                if (cancelled) {
                    return;
                }

                if (!silent) {
                    setUseApi(false);
                    setAllowMockFallback(true);
                    setApiRooms([]);
                    setApiActiveRoom(null);
                    setApiMessages([]);
                    setNotice("채팅 목록을 불러오지 못했어요.");
                }

                loadedChatIdentityRef.current = loadIdentity;
                setChatListReady(true);
                return;
            }

            if (cancelled) {
                return;
            }

            if (!listed.ok) {
                if (!silent) {
                    setUseApi(false);
                    setAllowMockFallback(listed.fallbackMock);
                    setApiRooms([]);
                    setApiActiveRoom(null);
                    setApiMessages([]);

                    if (!listed.fallbackMock) {
                        setNotice(listed.message);
                    }
                }

                loadedChatIdentityRef.current = loadIdentity;
                setChatListReady(true);
                return;
            }

            // 목업 방 ID(room-seller-...)로 실 API를 치면 500이 난다.
            if (roomId && !isChatRoomUuid(roomId)) {
                setUseApi(false);
                setAllowMockFallback(true);
                setNotice("채팅방을 열 수 없어요. 상품 상세에서 다시 시도해 주세요.");
                loadedChatIdentityRef.current = loadIdentity;
                setChatListReady(true);
                return;
            }

            setUseApi(true);
            setAllowMockFallback(false);
            let rooms = listed.rooms;

            if (roomId) {
                const detail = await getChatRoomClient(roomId);

                if (cancelled) {
                    return;
                }

                if (detail.ok) {
                    const listed = rooms.find((item) => item.id === roomId);
                    // 단건에 스냅샷이 비면 목록에서 채운 상품 카드를 유지한다.
                    const detailTitle = detail.room.productTitle.trim();
                    const listedTitle = listed?.productTitle.trim() ?? "";
                    const merged = {
                        ...detail.room,
                        productTitle:
                            detailTitle && detailTitle !== "상품"
                                ? detailTitle
                                : listedTitle && listedTitle !== "상품"
                                  ? listedTitle
                                  : detailTitle || listedTitle || "상품",
                        productImageUrl:
                            detail.room.productImageUrl.trim() ||
                            listed?.productImageUrl.trim() ||
                            "",
                        productPrice: pickMergedProductPrice(
                            detail.room.productPrice,
                            listed?.productPrice,
                        ),
                        productStatus:
                            detail.room.productStatus.trim() || listed?.productStatus.trim() || "",
                        lastMessage: listed?.lastMessage || detail.room.lastMessage,
                        lastMessageAt: listed?.lastMessageAt || detail.room.lastMessageAt,
                        unreadCount: detail.room.unreadCount,
                    };

                    setApiActiveRoom(merged);
                    rooms = rooms.some((item) => item.id === roomId)
                        ? rooms.map((item) => (item.id === roomId ? merged : item))
                        : [merged, ...rooms];
                } else if (!detail.fallbackMock) {
                    setNotice(detail.message);
                }

                const messageList = await listChatMessagesClient(roomId);

                if (cancelled) {
                    return;
                }

                if (messageList.ok) {
                    setApiMessages(messageList.messages);

                    // 조회에 성공한 뒤에만 읽음 처리해, 못 본 메시지의 미확인이 사라지지 않게 한다.
                    const read = await markChatRoomReadClient(roomId);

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
                loadedChatIdentityRef.current = loadIdentity;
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

        const accepted: ChatAttachment[] = [];
        let overflow = false;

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

            if (attachments.length + accepted.length >= CHAT_MEDIA_MAX) {
                overflow = true;
                continue;
            }

            const previewUrl = URL.createObjectURL(file);
            draftPreviewUrlsRef.current.add(previewUrl);
            accepted.push({
                id: `file-${Date.now()}-${file.name}-${file.size}`,
                name: file.name,
                kind: toChatAttachmentKind(file),
                file,
                // 첨부 가능한 파일만 미리보기 URL을 만든다. 목업 메시지도 같은 URL을 쓴다.
                url: previewUrl,
            });
        }

        if (overflow) {
            setNotice(`채팅 미디어는 최대 ${CHAT_MEDIA_MAX}개까지예요.`);
        }

        if (accepted.length === 0) {
            return;
        }

        setAttachments((prev) => {
            const room = Math.max(0, CHAT_MEDIA_MAX - prev.length);

            if (accepted.length <= room) {
                return [...prev, ...accepted];
            }

            accepted.slice(room).forEach((attachment) => {
                revokeChatPreviewUrl(attachment.url);
                if (attachment.url) {
                    draftPreviewUrlsRef.current.delete(attachment.url);
                }
            });
            return [...prev, ...accepted.slice(0, room)];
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

            const sent = await sendChatMessageClient({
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
            setApiMessages((current) =>
                current.some((message) => message.id === sent.message.id)
                    ? current
                    : [...current, sent.message],
            );
            setApiRooms((current) =>
                current.map((room) =>
                    room.id === roomId
                        ? {
                              ...room,
                              lastMessage: sent.message.content.trim() || room.lastMessage,
                              lastMessageAt: sent.message.createdAt,
                          }
                        : room,
                ),
            );
            setApiActiveRoom((current) =>
                current && current.id === roomId
                    ? {
                          ...current,
                          lastMessage: sent.message.content.trim() || current.lastMessage,
                          lastMessageAt: sent.message.createdAt,
                      }
                    : current,
            );
            // 대기 중 새로 입력한 초안은 지우지 않는다.
            setDraft((current) => (current.trim() === sentDraft ? "" : current));
            // 실채팅 메시지는 서버 URL을 쓰므로 초안 미리보기는 여기서 해제한다.
            revokeChatPreviewUrls(pending);
            pending.forEach((attachment) => {
                if (attachment.url) {
                    draftPreviewUrlsRef.current.delete(attachment.url);
                }
            });
            setAttachments([]);
            return;
        }

        sendChatMessage(roomId, content, attachments);
        setDraft("");
        // 목업 메시지가 같은 blob URL을 계속 쓰므로 전송 직후에는 해제하지 않는다.
        attachments.forEach((attachment) => {
            if (attachment.url) {
                draftPreviewUrlsRef.current.delete(attachment.url);
            }
        });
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

        // 실채팅에는 로컬 거래 카드를 올리지 않는다.
        if (useApi || isChatRoomUuid(roomId)) {
            setNotice("지금은 구매 승인을 처리할 수 없어요.");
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

        if (useApi || isChatRoomUuid(roomId)) {
            setApproveTarget(null);
            setNotice("지금은 구매 승인을 처리할 수 없어요.");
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
        setNotice("판매를 승인했어요. 목업 방의 로컬 거래만 바뀌며 실제 거래에는 반영되지 않아요.");
    }

    function handleReject(message: ChatMessage) {
        if (!roomId || !message.purchaseId) {
            return;
        }

        if (useApi || isChatRoomUuid(roomId)) {
            setNotice("지금은 구매 거절을 처리할 수 없어요.");
            return;
        }

        setRejectTarget(message);
    }

    function confirmReject() {
        if (!roomId || !rejectTarget?.purchaseId) {
            return;
        }

        if (useApi || isChatRoomUuid(roomId)) {
            setRejectTarget(null);
            setNotice("지금은 구매 거절을 처리할 수 없어요.");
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

    function handlePurchaseRequest() {
        // 실채팅은 구매 API 연동 전이라 목업 구매신청을 보내지 않는다.
        if (!roomId || !activeRoom || useApi || isChatRoomUuid(roomId)) {
            if (useApi || (roomId && isChatRoomUuid(roomId))) {
                setNotice("채팅에서 판매자와 상의해 주세요.");
            }
            return;
        }

        sendPurchaseRequestMessage(roomId, {
            productId: activeRoom.productId,
            productTitle: activeRoom.productTitle,
            productImageUrl: activeRoom.productImageUrl,
            productPrice: activeRoom.productPrice ?? 0,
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
        setNotice("채팅방에서 나갔어요.");
        setDraft("");
        draftPreviewUrlsRef.current.forEach((url) => revokeChatPreviewUrl(url));
        draftPreviewUrlsRef.current.clear();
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
                        onDraftChange={setDraft}
                        onAttach={handleAttach}
                        onRemoveAttachment={(id) =>
                            setAttachments((prev) => {
                                const target = prev.find((file) => file.id === id);
                                revokeChatPreviewUrl(target?.url);
                                if (target?.url) {
                                    draftPreviewUrlsRef.current.delete(target.url);
                                }
                                return prev.filter((file) => file.id !== id);
                            })
                        }
                        onSend={() => {
                            void handleSend();
                        }}
                        onToggleTranslate={(messageId) => {
                            void handleToggleTranslate(messageId);
                        }}
                        onApprove={handleApprove}
                        onReject={handleReject}
                        onPurchaseRequest={
                            useApi || (roomId !== undefined && isChatRoomUuid(roomId))
                                ? undefined
                                : handlePurchaseRequest
                        }
                        onReport={() =>
                            setNotice("신고 기능은 아직 준비 중이에요. 접수되지 않았습니다.")
                        }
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
                            : (activeRoom.productPrice ?? 0)
                    }
                    submitting={approveSubmitting}
                    onClose={() => setApproveTarget(null)}
                    onConfirm={handleApproveConfirm}
                />
            ) : null}
        </>
    );
}
