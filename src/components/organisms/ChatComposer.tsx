import { useId, useRef } from "react";
import { Button } from "@/components/atoms/Button";
import { CHAT_MEDIA_ACCEPT, CHAT_MEDIA_MAX, type ChatAttachment } from "@/features/chat/model/Chat";

type ChatComposerProps = {
    value: string;
    attachments: ChatAttachment[];
    disabled: boolean;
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
    freezeMessage,
    onChange,
    onAttach,
    onRemoveAttachment,
    onSend,
}: ChatComposerProps) {
    const fileId = useId();
    const inputRef = useRef<HTMLTextAreaElement>(null);

    return (
        <div className="border-t border-[#E7DFD6] bg-white px-4 py-3">
            {freezeMessage ? (
                <p className="mb-2 text-xs text-[#BA5847]">{freezeMessage}</p>
            ) : null}
            {attachments.length > 0 ? (
                <ul className="mb-2 flex flex-wrap gap-2">
                    {attachments.map((file) => (
                        <li
                            key={file.id}
                            className="inline-flex items-center gap-2 rounded-full border border-[#E7DFD6] bg-[#FFFDF9] px-3 py-1 text-xs text-[#6F675F]"
                        >
                            <span>
                                {file.kind === "video" ? "동영상" : "사진"} · {file.name}
                            </span>
                            <button
                                type="button"
                                className="text-[#BA5847]"
                                onClick={() => onRemoveAttachment(file.id)}
                            >
                                삭제
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}
            <div className="flex items-end gap-2">
                <label
                    htmlFor={fileId}
                    className="mb-1 inline-flex cursor-pointer items-center justify-center rounded-full border border-[#E7DFD6] bg-white px-3 py-2 text-xs font-medium text-[#49382F] hover:bg-[#FBF7F3]"
                >
                    첨부
                </label>
                <input
                    id={fileId}
                    type="file"
                    accept={CHAT_MEDIA_ACCEPT}
                    multiple
                    className="hidden"
                    disabled={disabled}
                    onChange={(event) => {
                        onAttach(event.target.files);
                        event.target.value = "";
                    }}
                />
                <textarea
                    ref={inputRef}
                    value={value}
                    rows={1}
                    disabled={disabled}
                    placeholder="메시지를 입력해 주세요"
                    className="max-h-28 min-h-10 flex-1 resize-none rounded-2xl border border-[#E7DFD6] bg-white px-4 py-2.5 text-sm text-[#1C1917] outline-none placeholder:text-[#B3A89F] focus:border-[#CDBFB2]"
                    onChange={(event) => onChange(event.target.value)}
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
                    disabled={disabled || (value.trim() === "" && attachments.length === 0)}
                    onClick={onSend}
                    className="mb-1"
                >
                    보내기
                </Button>
            </div>
            <p className="mt-2 text-[11px] text-[#8A8178]">
                사진·동영상은 최대 {CHAT_MEDIA_MAX}개 · png, jpg, jpeg, mp4, mov
            </p>
        </div>
    );
}
