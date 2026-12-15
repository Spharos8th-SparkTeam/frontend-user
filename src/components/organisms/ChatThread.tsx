import { useEffect, useRef } from "react";
import { Button } from "@/components/atoms/Button";
import { ChatMessageBubble } from "@/components/molecules/ChatMessageBubble";
import { ChatComposer } from "@/components/organisms/ChatComposer";
import { ChatProductBar } from "@/components/organisms/ChatProductBar";
import { ChatSystemCard } from "@/components/organisms/ChatSystemCard";
import type { ChatAttachment, ChatMessage, ChatRoom } from "@/features/chat/model/Chat";

type ChatThreadProps = {
    room: ChatRoom | null;
    messages: ChatMessage[];
    draft: string;
    attachments: ChatAttachment[];
    translatedIds: Set<string>;
    translatingMessageId?: string;
    freezeMessage?: string;
    notice?: string;
    noticeActionLabel?: string;
    attachDisabled?: boolean;
    sending?: boolean;
    onDraftChange: (value: string) => void;
    onAttach: (files: FileList | null) => void;
    onRemoveAttachment: (id: string) => void;
    onSend: () => void;
    onToggleTranslate: (messageId: string) => void;
    onApprove: (message: ChatMessage) => void;
    onReject: (message: ChatMessage) => void;
    onPurchaseRequest?: () => void;
    onReport: () => void;
    onLeave: () => void;
    onNoticeAction?: () => void;
};

export function ChatThread({
    room,
    messages,
    draft,
    attachments,
    translatedIds,
    translatingMessageId,
    freezeMessage,
    notice,
    noticeActionLabel,
    attachDisabled = false,
    sending = false,
    onDraftChange,
    onAttach,
    onRemoveAttachment,
    onSend,
    onToggleTranslate,
    onApprove,
    onReject,
    onPurchaseRequest,
    onReport,
    onLeave,
    onNoticeAction,
}: ChatThreadProps) {
    const messageListRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const list = messageListRef.current;

        if (!list) {
            return;
        }

        list.scrollTop = list.scrollHeight;
    }, [messages.length, room?.id]);

    if (!room) {
        return (
            <section className="flex h-full min-h-0 items-center justify-center clay-panel rounded-clay border-dashed px-6">
                <p className="text-sm text-[#6B678A]">대화방을 선택해 주세요.</p>
            </section>
        );
    }

    return (
        <section className="flex h-full min-h-0 flex-col overflow-hidden clay-panel rounded-clay">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-clay-line px-4 py-3">
                <div>
                    <p className="text-sm font-semibold text-[#29264B]">{room.peerName}</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="secondary" onClick={onReport}>
                        신고
                    </Button>
                    <Button variant="secondary" onClick={onLeave}>
                        나가기
                    </Button>
                </div>
            </header>
            <div className="shrink-0 border-b border-clay-line px-4 py-3">
                <ChatProductBar room={room} onPurchaseRequest={onPurchaseRequest} />
            </div>
            {notice ? (
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-clay-line bg-clay-butter/40 px-4 py-2">
                    <p className="text-xs text-[#7A5C00]">{notice}</p>
                    {onNoticeAction && noticeActionLabel ? (
                        <Button
                            variant="secondary"
                            className="h-auto shrink-0 px-2 py-1 text-xs"
                            onClick={onNoticeAction}
                        >
                            {noticeActionLabel}
                        </Button>
                    ) : null}
                </div>
            ) : null}
            <div ref={messageListRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                {/* 짧은 대화는 입력창 위에 붙이고, 긴 대화는 이 칸만 스크롤한다. */}
                <div className="mt-auto flex flex-col gap-4 px-4 py-4">
                    {messages.map((message) =>
                        message.sender === "system" ? (
                            <ChatSystemCard
                                key={message.id}
                                message={message}
                                myRole={room.myRole}
                                onApprove={() => onApprove(message)}
                                onReject={() => onReject(message)}
                            />
                        ) : (
                            <ChatMessageBubble
                                key={message.id}
                                message={message}
                                showOriginal={!translatedIds.has(message.id)}
                                translating={translatingMessageId === message.id}
                                onToggleTranslate={() => onToggleTranslate(message.id)}
                            />
                        ),
                    )}
                </div>
            </div>
            <div className="shrink-0">
                <ChatComposer
                    value={draft}
                    attachments={attachments}
                    disabled={Boolean(freezeMessage) || sending}
                    attachDisabled={attachDisabled}
                    freezeMessage={freezeMessage}
                    onChange={onDraftChange}
                    onAttach={onAttach}
                    onRemoveAttachment={onRemoveAttachment}
                    onSend={onSend}
                />
            </div>
        </section>
    );
}
