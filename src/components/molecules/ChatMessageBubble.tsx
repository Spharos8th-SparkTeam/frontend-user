import { Button } from "@/components/atoms/Button";
import type { ChatMessage } from "@/features/chat/model/Chat";

type ChatMessageBubbleProps = {
    message: ChatMessage;
    showOriginal: boolean;
    translating?: boolean;
    onToggleTranslate: () => void;
};

export function ChatMessageBubble({
    message,
    showOriginal,
    translating = false,
    onToggleTranslate,
}: ChatMessageBubbleProps) {
    const mine = message.sender === "me";
    const body =
        !showOriginal && message.translatedContent ? message.translatedContent : message.content;
    // 본문 없는(미디어만) 메시지는 backend-chat이 번역을 거절한다.
    const canTranslate =
        !mine && message.sender === "peer" && message.content.trim() !== "";

    return (
        <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] sm:max-w-[70%] ${mine ? "items-end" : "items-start"}`}>
                <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-6 ${
                        mine
                            ? "bg-[#29264B] text-white"
                            : "border border-clay-line bg-white/90 text-[#29264B]"
                    }`}
                >
                    {body.trim() !== "" ? (
                        <p className="whitespace-pre-wrap">{body}</p>
                    ) : null}
                    {message.attachments && message.attachments.length > 0 ? (
                        <ul className={`space-y-1 ${body.trim() !== "" ? "mt-2" : ""}`}>
                            {message.attachments.map((file) => (
                                <li
                                    key={file.id}
                                    className={`text-xs ${mine ? "text-white/80" : "text-[#6B678A]"}`}
                                >
                                    {file.kind === "video" ? "동영상" : "사진"} · {file.name}
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </div>
                <div
                    className={`mt-1 flex items-center gap-2 ${mine ? "justify-end" : "justify-start"}`}
                >
                    <span className="text-[11px] text-[#6B678A]">{message.createdAt}</span>
                    {canTranslate ? (
                        <Button
                            variant="ghost"
                            className="h-auto px-1.5 py-0.5 text-[11px] text-[#6B678A]"
                            disabled={translating}
                            onClick={onToggleTranslate}
                        >
                            {translating
                                ? "번역 중…"
                                : showOriginal || !message.translatedContent
                                  ? "번역하기"
                                  : "원문 보기"}
                        </Button>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
