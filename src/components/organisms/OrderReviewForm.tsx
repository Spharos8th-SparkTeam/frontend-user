"use client";

import { useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Textarea } from "@/components/atoms/Textarea";

type OrderReviewFormProps = {
    onSubmit: (payload: { rating: number; content: string }) => void;
};

const MAX_MEDIA_COUNT = 2;

export function OrderReviewForm({ onSubmit }: OrderReviewFormProps) {
    const [rating, setRating] = useState(5);
    const [content, setContent] = useState("");
    const [mediaCount, setMediaCount] = useState(0);
    const [submitted, setSubmitted] = useState(false);

    function submit() {
        setSubmitted(true);
        onSubmit({ rating, content: content.trim() });
    }

    if (submitted) {
        return (
            <section className="rounded-2xl border border-[#E7DFD6] bg-white p-5 sm:p-6">
                <p className="text-sm text-[#2F7D4A]">
                    리뷰가 등록됐어요. 아직 서버에는 저장하지 않아요. 리뷰와 첨부 파일은 3개월간
                    보관됩니다.
                </p>
            </section>
        );
    }

    return (
        <section className="rounded-2xl border border-[#E7DFD6] bg-white p-5 sm:p-6">
            <h2 className="text-base font-semibold text-[#1C1917]">리뷰 남기기</h2>
            <p className="mt-4 text-sm text-[#8A8178]">별점</p>
            <div
                className="mt-2 flex flex-wrap items-center gap-2"
                role="radiogroup"
                aria-label="별점"
            >
                {[1, 2, 3, 4, 5].map((value) => {
                    const selected = value <= rating;

                    return (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={value === rating}
                            onClick={() => setRating(value)}
                            className={
                                selected ? "text-2xl text-[#BA5847]" : "text-2xl text-[#E7DFD6]"
                            }
                        >
                            ★
                        </button>
                    );
                })}
                <span className="ml-2 text-sm font-semibold text-[#1C1917]">{rating}</span>
            </div>
            <div className="mt-5">
                <p className="text-sm text-[#8A8178]">후기글 (선택)</p>
                <div className="mt-2">
                    <Textarea
                        id="order-review-content"
                        value={content}
                        onChange={setContent}
                        placeholder="거래는 어땠나요?"
                        rows={4}
                    />
                </div>
            </div>
            <div className="mt-5">
                <p className="text-sm text-[#8A8178]">사진 및 동영상 (선택)</p>
                <p className="mt-2 text-sm text-[#6F675F]">
                    사진과 동영상은 합쳐 최대 {MAX_MEDIA_COUNT}개까지 첨부할 수 있어요. 현재{" "}
                    {mediaCount}/{MAX_MEDIA_COUNT}
                </p>
                <label className="mt-3 inline-flex cursor-pointer rounded-full border border-[#E7DFD6] bg-[#FFF9F4] px-4 py-2 text-sm text-[#49382F]">
                    사진 첨부하기
                    <input
                        type="file"
                        accept="image/*,video/*"
                        multiple
                        className="sr-only"
                        onChange={(event) => {
                            const files = Array.from(event.target.files ?? []);
                            setMediaCount(Math.min(files.length, MAX_MEDIA_COUNT));
                        }}
                    />
                </label>
            </div>
            <div className="mt-6">
                <Button variant="accent" onClick={submit}>
                    리뷰 등록
                </Button>
            </div>
        </section>
    );
}
