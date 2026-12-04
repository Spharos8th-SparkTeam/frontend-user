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
                    ? "border-[#E8B4A6] bg-clay-butter/40"
                    : "border-transparent hover:border-clay-line hover:bg-white"
            }`}
        >
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[16px] bg-[#FFF0E8]">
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
                    <p className="truncate text-sm font-semibold text-[#29264B]">{room.peerName}</p>
                    <span className="shrink-0 text-[11px] text-[#6B678A]">{room.lastMessageAt}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-[#6B678A]">{room.productTitle}</p>
                <p className="mt-1 line-clamp-1 text-sm text-[#6B678A]">{room.lastMessage}</p>
            </div>
            {room.unreadCount > 0 ? (
                <span className="mt-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#8454E8] px-1.5 text-[11px] font-medium text-white">
                    {room.unreadCount}
                </span>
            ) : null}
        </Link>
    );
}
