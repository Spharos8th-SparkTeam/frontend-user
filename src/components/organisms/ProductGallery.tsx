"use client";

import { useState } from "react";
import NextImage from "next/image";

type ProductGalleryProps = {
    title: string;
    images: string[];
};

export function ProductGallery({ title, images }: ProductGalleryProps) {
    const [selectedIndex, setSelectedIndex] = useState(0);
    const selected = images[selectedIndex] ?? images[0];

    return (
        <div>
            <div className="relative aspect-square overflow-hidden rounded-[28px] bg-[#F4EFE9]">
                {selected ? (
                    <NextImage
                        src={selected}
                        alt={title}
                        fill
                        sizes="(min-width: 1024px) 560px, 100vw"
                        className="object-cover"
                        priority
                    />
                ) : null}
            </div>
            {images.length > 0 ? (
                <ul className="mt-3 flex gap-2 overflow-x-auto p-1" aria-label="사진 목록">
                    {images.map((image, index) => {
                        const current = image === selected && index === selectedIndex;

                        return (
                            <li key={`${image}-${index}`} className="shrink-0">
                                <button
                                    type="button"
                                    aria-current={current ? "true" : undefined}
                                    aria-label={`사진 ${index + 1}`}
                                    onClick={() => setSelectedIndex(index)}
                                    className={`relative h-16 w-16 overflow-hidden rounded-xl bg-[#F4EFE9] ${
                                        current ? "ring-2 ring-[#49382F]" : "ring-1 ring-[#E7DFD6]"
                                    }`}
                                >
                                    <NextImage
                                        src={image}
                                        alt=""
                                        fill
                                        sizes="64px"
                                        className="object-cover"
                                    />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : null}
        </div>
    );
}
