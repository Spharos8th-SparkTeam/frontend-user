import { useRef, useState } from "react";
import { Text } from "@/components/atoms/Text";
import { MediaSlot } from "@/components/atoms/MediaSlot";
import { FormField } from "@/components/molecules/FormField";
import { InlineLink } from "@/components/molecules/InlineLink";

export type SellMediaUploadStatus = "uploading" | "uploaded" | "failed";

export type SellMediaItem = {
    id: string;
    src: string;
    alt: string;
    video?: boolean;
    mediaUuid?: string;
    mediaUrl?: string;
    objectKey?: string;
    uploadStatus?: SellMediaUploadStatus;
    uploadError?: string;
};

type MediaUploaderProps = {
    id: string;
    label: string;
    hint: string;
    note: string;
    actionLabel: string;
    representativeBadge: string;
    prohibitedHref: string;
    prohibitedLabel: string;
    media: SellMediaItem[];
    mediaLimit?: number;
    // 수정 API 연동 전에는 파일 추가를 막는다.
    mediaAddDisabled?: boolean;
    retryLabel?: string;
    removeLabel?: string;
    onSelectFile: (file: File) => void;
    onRetryFile?: (itemId: string, file: File) => void;
    onRemoveMedia?: (itemId: string) => void;
    onMoveMedia: (fromIndex: number, toIndex: number) => void;
};

export function MediaUploader({
    id,
    label,
    hint,
    note,
    actionLabel,
    representativeBadge,
    prohibitedHref,
    prohibitedLabel,
    media,
    mediaLimit = 10,
    mediaAddDisabled = false,
    retryLabel = "다시 선택",
    removeLabel = "삭제",
    onSelectFile,
    onRetryFile,
    onRemoveMedia,
    onMoveMedia,
}: MediaUploaderProps) {
    const [overIndex, setOverIndex] = useState<number | null>(null);
    const retryInputRef = useRef<HTMLInputElement>(null);
    const [retryTargetId, setRetryTargetId] = useState<string | null>(null);
    const canAdd = !mediaAddDisabled && media.length < mediaLimit;
    const representativeIndex = media.findIndex((item) => !item.video);

    return (
        <FormField id={id} label={label} required hint={hint}>
            <input
                ref={retryInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.mp4,.mov"
                className="sr-only"
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    const targetId = retryTargetId;

                    event.target.value = "";
                    setRetryTargetId(null);

                    if (!file || !targetId || !onRetryFile) {
                        return;
                    }

                    onRetryFile(targetId, file);
                }}
            />
            <div className="flex flex-wrap gap-3">
                {media.map((item, index) => {
                    const canDrag = !item.video && item.uploadStatus !== "failed";
                    const canRemoveUploaded =
                        Boolean(onRemoveMedia) &&
                        item.uploadStatus !== "uploading" &&
                        item.uploadStatus !== "failed";

                    return (
                        <div
                            key={item.id}
                            className={`relative w-28 sm:w-32 ${
                                overIndex === index ? "rounded-2xl ring-2 ring-[#8454E8]" : ""
                            }`}
                            onDragOver={(event) => {
                                event.preventDefault();
                                setOverIndex(index);
                            }}
                            onDragLeave={() => {
                                setOverIndex((current) => (current === index ? null : current));
                            }}
                            onDrop={(event) => {
                                event.preventDefault();
                                setOverIndex(null);
                                const rawIndex = event.dataTransfer.getData("text/plain");
                                const fromIndex = Number(rawIndex);

                                if (rawIndex === "" || Number.isNaN(fromIndex)) {
                                    return;
                                }

                                onMoveMedia(fromIndex, index);
                            }}
                        >
                            {/* 드래그는 사진 영역만. ×는 형제라 드래그 시작과 겹치지 않는다. */}
                            <div
                                className={`relative ${
                                    canDrag ? "cursor-grab active:cursor-grabbing" : ""
                                }`}
                                draggable={canDrag}
                                onDragStart={(event) => {
                                    if (!canDrag) {
                                        event.preventDefault();
                                        return;
                                    }

                                    event.dataTransfer.setData("text/plain", String(index));
                                    event.dataTransfer.effectAllowed = "move";
                                }}
                            >
                                <MediaSlot
                                    id={`${id}-${item.id}`}
                                    src={item.src}
                                    alt={item.alt}
                                    badge={
                                        index === representativeIndex
                                            ? representativeBadge
                                            : undefined
                                    }
                                    actionLabel={actionLabel}
                                />
                                {item.uploadStatus === "uploading" ? (
                                    <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-[#29264B]/55 px-2 text-center text-[11px] font-medium text-white">
                                        업로드 중
                                    </div>
                                ) : null}
                                {item.uploadStatus === "failed" ? (
                                    <div className="absolute inset-0 flex flex-col items-center justify-end gap-1 rounded-2xl bg-[#29264B]/70 p-2">
                                        <p className="line-clamp-2 text-center text-[10px] text-white">
                                            {item.uploadError?.trim() || "업로드 실패"}
                                        </p>
                                        <div className="flex w-full gap-1">
                                            {onRetryFile ? (
                                                <button
                                                    type="button"
                                                    className="flex-1 rounded-md bg-white px-1 py-1 text-[10px] font-medium text-[#29264B]"
                                                    onClick={() => {
                                                        setRetryTargetId(item.id);
                                                        retryInputRef.current?.click();
                                                    }}
                                                >
                                                    {retryLabel}
                                                </button>
                                            ) : null}
                                            {onRemoveMedia ? (
                                                <button
                                                    type="button"
                                                    className="flex-1 rounded-md bg-[#FF6B6B] px-1 py-1 text-[10px] font-medium text-white"
                                                    onClick={() => onRemoveMedia(item.id)}
                                                >
                                                    {removeLabel}
                                                </button>
                                            ) : null}
                                        </div>
                                    </div>
                                ) : null}
                            </div>
                            {canRemoveUploaded ? (
                                <button
                                    type="button"
                                    aria-label={`${removeLabel}: ${item.alt}`}
                                    className="absolute right-1.5 top-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-[#29264B]/80 text-sm font-medium leading-none text-white hover:bg-[#29264B]"
                                    onClick={() => onRemoveMedia?.(item.id)}
                                >
                                    ×
                                </button>
                            ) : null}
                        </div>
                    );
                })}
                {canAdd ? (
                    <div className="w-28 sm:w-32">
                        <MediaSlot
                            id={id}
                            alt={actionLabel}
                            actionLabel={actionLabel}
                            countLabel={`${media.length}/${mediaLimit}`}
                            required={media.length === 0}
                            onSelectFile={onSelectFile}
                        />
                    </div>
                ) : null}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <Text variant="catalog" className="font-normal normal-case tracking-normal">
                    {note}
                </Text>
                <InlineLink href={prohibitedHref}>{prohibitedLabel}</InlineLink>
            </div>
        </FormField>
    );
}
