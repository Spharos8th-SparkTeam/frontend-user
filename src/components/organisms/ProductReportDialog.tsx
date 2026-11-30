"use client";

import { useEffect, useId, useRef, useState } from "react";
import NextImage from "next/image";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Textarea } from "@/components/atoms/Textarea";

const REPORT_PHOTO_LIMIT = 5;

type ReportPhoto = {
    id: string;
    url: string;
};

type ProductReportDialogProps = {
    productTitle: string;
    onClose: () => void;
    onSubmit: () => void;
};

export function ProductReportDialog({ productTitle, onClose, onSubmit }: ProductReportDialogProps) {
    const titleId = useId();
    const contentId = useId();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const photosRef = useRef<ReportPhoto[]>([]);
    const [content, setContent] = useState("");
    const [photos, setPhotos] = useState<ReportPhoto[]>([]);
    const canSubmit = content.trim().length > 0;

    useEffect(() => {
        photosRef.current = photos;
    }, [photos]);

    useEffect(() => {
        return () => {
            photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url));
        };
    }, []);

    function addPhotos(fileList: FileList | null) {
        if (!fileList) {
            return;
        }

        const room = REPORT_PHOTO_LIMIT - photos.length;
        const nextPhotos = Array.from(fileList)
            .filter((file) => file.type === "image/png" || file.type === "image/jpeg")
            .slice(0, room)
            .map((file, index) => ({
                id: `${file.name}-${file.lastModified}-${index}`,
                url: URL.createObjectURL(file),
            }));

        setPhotos((current) => [...current, ...nextPhotos]);
    }

    function removePhoto(photoId: string) {
        setPhotos((current) => {
            const target = current.find((photo) => photo.id === photoId);

            if (target) {
                URL.revokeObjectURL(target.url);
            }

            return current.filter((photo) => photo.id !== photoId);
        });
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 px-4">
            <form
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="w-full max-w-md rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(90,60,30,0.04)] sm:p-6"
                onSubmit={(event) => {
                    event.preventDefault();

                    if (!canSubmit) {
                        return;
                    }

                    onSubmit();
                }}
            >
                <h2 id={titleId} className="text-lg font-semibold text-[#1C1917]">
                    상품 신고
                </h2>
                <p className="mt-1 text-sm text-[#6F675F]">{productTitle}</p>
                <label htmlFor={contentId} className="mt-4 block text-xs text-[#6F675F]">
                    내용
                </label>
                <Textarea
                    id={contentId}
                    value={content}
                    rows={4}
                    onChange={setContent}
                    className="mt-2 min-h-28"
                />
                <div className="mt-3">
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={photos.length >= REPORT_PHOTO_LIMIT}
                        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#E7DFD6] bg-[#FFF9F4] px-4 py-4 text-sm font-medium text-[#49382F] hover:bg-white disabled:cursor-not-allowed disabled:text-[#B3A89F]"
                    >
                        <Icon name="camera" className="h-5 w-5 text-[#6F675F]" />
                        사진 첨부하기 (최대 5장)
                    </button>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg"
                        multiple
                        className="sr-only"
                        onChange={(event) => {
                            addPhotos(event.target.files);
                            event.target.value = "";
                        }}
                    />
                </div>
                {photos.length > 0 ? (
                    <ul className="mt-3 flex gap-2">
                        {photos.map((photo, index) => (
                            <li key={photo.id} className="relative">
                                <div className="relative h-16 w-16 overflow-hidden rounded-xl bg-[#F4EFE9]">
                                    <NextImage
                                        src={photo.url}
                                        alt={`첨부 사진 ${index + 1}`}
                                        fill
                                        unoptimized
                                        sizes="64px"
                                        className="object-cover"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => removePhoto(photo.id)}
                                    className="mt-1 text-xs text-[#6F675F] underline-offset-4 hover:underline"
                                >
                                    삭제
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : null}
                <div className="mt-5 flex justify-end gap-2">
                    <Button variant="secondary" onClick={onClose}>
                        닫기
                    </Button>
                    <Button
                        type="submit"
                        disabled={!canSubmit}
                        className="disabled:cursor-not-allowed disabled:bg-[#E7DFD6] disabled:text-[#8A8178]"
                    >
                        접수
                    </Button>
                </div>
            </form>
        </div>
    );
}
