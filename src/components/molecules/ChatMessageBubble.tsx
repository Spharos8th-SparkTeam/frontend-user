import { Button } from "@/components/atoms/Button";
import type { ChatMessage } from "@/features/chat/model/Chat";

type ChatMessageBubbleProps = {
    message: ChatMessage;
    showOriginal: boolean;
    onToggleTranslate: () => void;
};

export function ChatMessageBubble({
    message,
    showOriginal,
    onToggleTranslate,
}: ChatMessageBubbleProps) {
    const mine = message.sender === "me";
    const body =
        !showOriginal && message.translatedContent ? message.translatedContent : message.content;

    return (
        <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] sm:max-w-[70%] ${mine ? "items-end" : "items-start"}`}>
                <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-6 ${
                        mine
                            ? "bg-[#49382F] text-white"
                            : "border border-[#E7DFD6] bg-white text-[#1C1917]"
                    }`}
                >
                    <p className="whitespace-pre-wrap">{body}</p>
                    {message.attachments && message.attachments.length > 0 ? (
                        <ul className="mt-2 space-y-1">
                            {message.attachments.map((file) => (
                                <li
                                    key={file.id}
                                    className={`text-xs ${mine ? "text-white/80" : "text-[#8A8178]"}`}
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
                    <span className="text-[11px] text-[#8A8178]">{message.createdAt}</span>
                    {!mine && message.sender === "peer" ? (
                        <Button
                            variant="ghost"
                            className="h-auto px-1.5 py-0.5 text-[11px] text-[#6F675F]"
                            onClick={onToggleTranslate}
                        >
                            {showOriginal || !message.translatedContent ? "번역하기" : "원문 보기"}
                        </Button>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
