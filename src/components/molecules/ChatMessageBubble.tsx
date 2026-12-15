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
    const hasBody = body.trim() !== "";
    const attachments = message.attachments ?? [];
    // 본문 없는(미디어만) 메시지는 backend-chat이 번역을 거절한다.
    const canTranslate = !mine && message.sender === "peer" && message.content.trim() !== "";

    return (
        <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] sm:max-w-[70%] ${mine ? "items-end" : "items-start"}`}>
                <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-6 ${
                        mine
                            ? "bg-[#1c1917] text-white"
                            : "border border-clay-line bg-white/90 text-[#1c1917]"
                    }`}
                >
                    {hasBody ? <p className="whitespace-pre-wrap">{body}</p> : null}
                    {attachments.length > 0 ? (
                        <ul className={`space-y-2 ${hasBody ? "mt-2" : ""}`}>
                            {attachments.map((file) => (
                                <li key={file.id}>
                                    {file.kind === "image" && file.url ? (
                                        // eslint-disable-next-line @next/next/no-img-element -- 채팅 첨부는 동적 S3 URL이라 img로 바로 표시한다.
                                        <img
                                            src={file.url}
                                            alt={file.name}
                                            className="aspect-square w-48 max-w-full rounded-xl object-cover"
                                        />
                                    ) : file.kind === "video" && file.url ? (
                                        <video
                                            src={file.url}
                                            controls
                                            playsInline
                                            className="aspect-square w-48 max-w-full rounded-xl bg-black/40 object-cover"
                                        />
                                    ) : (
                                        <span
                                            className={`text-xs ${mine ? "text-white/80" : "text-[#6f6a63]"}`}
                                        >
                                            {file.kind === "video" ? "동영상" : "사진"} ·{" "}
                                            {file.name}
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </div>
                <div
                    className={`mt-1 flex items-center gap-2 ${mine ? "justify-end" : "justify-start"}`}
                >
                    <span className="text-[11px] text-[#6f6a63]">{message.createdAt}</span>
                    {canTranslate ? (
                        <Button
                            variant="ghost"
                            className="h-auto px-1.5 py-0.5 text-[11px] text-[#6f6a63]"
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
