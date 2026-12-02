import NextImage from "next/image";
import Link from "next/link";
import type { ChatRoom } from "@/features/chat/model/Chat";
import { getChatHref } from "@/features/chat/model/Chat";

type ChatRoomItemProps = {
    room: ChatRoom;
    active: boolean;
};

export function ChatRoomItem({ room, active }: ChatRoomItemProps) {
    return (
        <Link
            href={getChatHref(room.id)}
            className={`flex gap-3 rounded-2xl border px-3 py-3 transition ${
                active
                    ? "border-[#E8B4A6] bg-[#FFF7F3]"
                    : "border-transparent hover:border-[#E7DFD6] hover:bg-white"
            }`}
        >
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[16px] bg-[#F4EFE9]">
                {room.productImageUrl ? (
                    <NextImage
                        src={room.productImageUrl}
                        alt={room.productTitle}
                        fill
                        sizes="56px"
                        className="object-cover"
                    />
                ) : null}
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-[#1C1917]">{room.peerName}</p>
                    <span className="shrink-0 text-[11px] text-[#8A8178]">{room.lastMessageAt}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-[#8A8178]">{room.productTitle}</p>
                <p className="mt-1 line-clamp-1 text-sm text-[#6F675F]">{room.lastMessage}</p>
            </div>
            {room.unreadCount > 0 ? (
                <span className="mt-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#BA5847] px-1.5 text-[11px] font-medium text-white">
                    {room.unreadCount}
                </span>
            ) : null}
        </Link>
    );
}
