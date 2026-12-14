import { Text } from "@/components/atoms/Text";
import { ChatRoomItem } from "@/components/molecules/ChatRoomItem";
import type { ChatRoom } from "@/features/chat/model/Chat";

type ChatRoomListProps = {
    rooms: ChatRoom[];
    activeRoomId?: string;
    emptyMessage?: string;
};

export function ChatRoomList({ rooms, activeRoomId, emptyMessage }: ChatRoomListProps) {
    return (
        <aside className="flex h-full max-h-full min-h-0 flex-col overflow-hidden clay-panel rounded-clay">
            <div className="shrink-0 border-b border-clay-line px-4 py-4">
                <Text variant="eyebrow">THREADS</Text>
                <h2 className="mt-1 text-base font-semibold text-[#29264B]">대화</h2>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
                {rooms.length === 0 ? (
                    <p className="px-3 py-8 text-center text-sm text-[#6B678A]">
                        {emptyMessage?.trim() || "메시지를 보내면 이 목록에 나타나요."}
                    </p>
                ) : (
                    <ul className="flex flex-col gap-1">
                        {rooms.map((room) => (
                            <li key={room.id}>
                                <ChatRoomItem room={room} active={room.id === activeRoomId} />
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </aside>
    );
}
