"use client";

import NextImage from "next/image";
import Link from "@/components/atoms/AppLink";
import { useState } from "react";
import type { ChatRoom } from "@/features/chat/model/Chat";
import { getChatHref } from "@/features/chat/model/Chat";
import { formatUsd } from "@/features/product/model/Product";

type ChatRoomItemProps = {
    room: ChatRoom;
    active: boolean;
};

export function ChatRoomItem({ room, active }: ChatRoomItemProps) {
    const [imageFailed, setImageFailed] = useState(false);
    const title = room.productTitle.trim() || "상품";
    const showImage = Boolean(room.productImageUrl.trim()) && !imageFailed;

    return (
        <Link
            href={getChatHref(room.id)}
            className={`flex gap-3 rounded-2xl border px-3 py-3 transition ${
                active
                    ? "border-[#E8B4A6] bg-clay-butter/40"
                    : "border-transparent hover:border-clay-line hover:bg-white"
            }`}
        >
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[16px] bg-[#FFF0E8]">
                {showImage ? (
                    <NextImage
                        src={room.productImageUrl}
                        alt={title}
                        fill
                        sizes="56px"
                        className="object-cover"
                        unoptimized
                        onError={() => setImageFailed(true)}
                    />
                ) : null}
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-[#1c1917]">{room.peerName}</p>
                    <span className="shrink-0 text-[11px] text-[#6f6a63]">
                        {room.lastMessageAt}
                    </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-[#6f6a63]">
                    {title}
                    {room.productPrice != null ? ` · ${formatUsd(room.productPrice)}` : ""}
                </p>
                <p className="mt-1 line-clamp-1 text-sm text-[#6f6a63]">{room.lastMessage}</p>
            </div>
            {room.unreadCount > 0 ? (
                <span className="mt-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#8c4a32] px-1.5 text-[11px] font-medium text-white">
                    {room.unreadCount}
                </span>
            ) : null}
        </Link>
    );
}
