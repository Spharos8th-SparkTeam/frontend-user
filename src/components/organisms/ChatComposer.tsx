import { useId, useRef } from "react";
import { Button } from "@/components/atoms/Button";
import {
    CHAT_MEDIA_ACCEPT,
    CHAT_MEDIA_MAX,
    CHAT_MESSAGE_MAX_LENGTH,
    type ChatAttachment,
} from "@/features/chat/model/Chat";

type ChatComposerProps = {
    value: string;
    attachments: ChatAttachment[];
    disabled: boolean;
    // 실채팅 첨부 업로드 연동 전 등에서 첨부 UI를 숨긴다.
    attachDisabled?: boolean;
    freezeMessage?: string;
    onChange: (value: string) => void;
    onAttach: (files: FileList | null) => void;
    onRemoveAttachment: (id: string) => void;
    onSend: () => void;
};

export function ChatComposer({
    value,
    attachments,
    disabled,
    attachDisabled = false,
    freezeMessage,
    onChange,
    onAttach,
    onRemoveAttachment,
    onSend,
}: ChatComposerProps) {
    const fileId = useId();
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const canAttach = !disabled && !attachDisabled;

    return (
        <div className="border-t border-clay-line bg-white px-4 py-3">
            {freezeMessage ? <p className="mb-2 text-xs text-[#8454E8]">{freezeMessage}</p> : null}
            {attachments.length > 0 && !attachDisabled ? (
                <ul className="mb-2 flex flex-wrap gap-2">
                    {attachments.map((file) => (
                        <li
                            key={file.id}
                            className="inline-flex items-center gap-2 rounded-full border border-clay-line bg-white/80 px-3 py-1 text-xs text-[#6B678A]"
                        >
                            <span>
                                {file.kind === "video" ? "동영상" : "사진"} · {file.name}
                            </span>
                            <button
                                type="button"
                                className="text-[#8454E8]"
                                onClick={() => onRemoveAttachment(file.id)}
                            >
                                삭제
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}
            <div className="flex items-end gap-2">
                {attachDisabled ? null : (
                    <>
                        <label
                            htmlFor={fileId}
                            className={`mb-1 inline-flex items-center justify-center rounded-full border border-clay-line bg-white/90 px-3 py-2 text-xs font-medium text-[#29264B] ${
                                canAttach
                                    ? "cursor-pointer hover:bg-[#FFF8F2]"
                                    : "cursor-not-allowed opacity-50"
                            }`}
                        >
                            첨부
                        </label>
                        <input
                            id={fileId}
                            type="file"
                            accept={CHAT_MEDIA_ACCEPT}
                            multiple
                            className="hidden"
                            disabled={!canAttach}
                            onChange={(event) => {
                                onAttach(event.target.files);
                                event.target.value = "";
                            }}
                        />
                    </>
                )}
                <textarea
                    ref={inputRef}
                    value={value}
                    rows={1}
                    maxLength={CHAT_MESSAGE_MAX_LENGTH}
                    disabled={disabled}
                    placeholder="메시지를 입력해 주세요"
                    className="max-h-28 min-h-10 flex-1 resize-none rounded-2xl border border-clay-line bg-white/90 shadow-clay-sm px-4 py-2.5 text-sm text-[#29264B] outline-none placeholder:text-[#9A96B0] focus:border-[#DCCBFF]"
                    onChange={(event) =>
                        onChange(event.target.value.slice(0, CHAT_MESSAGE_MAX_LENGTH))
                    }
                    onKeyDown={(event) => {
                        // 한글 IME 조합 중 Enter는 글자 확정용이다. 여기서 보내면 확정 글자가 한 번 더 전송된다.
                        if (
                            event.key === "Enter" &&
                            !event.shiftKey &&
                            !event.nativeEvent.isComposing &&
                            event.nativeEvent.keyCode !== 229
                        ) {
                            event.preventDefault();
                            onSend();
                        }
                    }}
                />
                <Button
                    variant="accent"
                    disabled={
                        disabled ||
                        (value.trim() === "" && (attachDisabled || attachments.length === 0))
                    }
                    onClick={onSend}
                    className="mb-1"
                >
                    보내기
                </Button>
            </div>
            <p className="mt-2 text-[11px] text-[#6B678A]">
                {attachDisabled
                    ? "첨부 업로드를 사용할 수 없어요. 텍스트만 보낼 수 있어요."
                    : `메시지는 최대 ${CHAT_MESSAGE_MAX_LENGTH}자 · 사진·동영상은 최대 ${CHAT_MEDIA_MAX}개 · png, jpg, jpeg, mp4, mov`}
            </p>
        </div>
    );
}
