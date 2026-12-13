import { resolveMemberNickname } from "@/features/chat/api/FetchMemberNickname";
import { CHAT_ROLE, type ChatRoom } from "@/features/chat/model/Chat";
import { readSellerPublicProfile } from "@/features/product/api/SellerPublicProfileStore";

export function buildFallbackChatPeerName(memberId: string): string {
    const id = memberId.trim();

    return id ? `회원 ${id.slice(0, 8)}` : "상대";
}

export function isPlaceholderChatPeerName(peerName: string, peerMemberId: string): boolean {
    const name = peerName.trim();
    const id = peerMemberId.trim();

    if (!name || name === "상대") {
        return true;
    }

    if (id && name === buildFallbackChatPeerName(id)) {
        return true;
    }

    // UUID 앞 8자리 축약 플레이스홀더
    return /^회원 [0-9a-f]{8}$/i.test(name);
}

// counterpartMemberId(회원 UUID)로 판매자 공개 프로필 닉네임을 읽는다.
export function resolveChatPeerNameByMemberId(memberId: string): string | undefined {
    const id = memberId.trim();

    if (!id) {
        return undefined;
    }

    const name = readSellerPublicProfile(id)?.name?.trim();

    return name || undefined;
}

export function resolveChatPeerMemberId(
    room: Pick<ChatRoom, "peerHandle" | "sellerId" | "myRole">,
): string {
    const fromHandle = room.peerHandle.trim();

    if (fromHandle) {
        return fromHandle;
    }

    // 목록 응답은 역할이 불확실해 buyer 기본값일 수 있다. 판매자 UUID라도 후보로 쓴다.
    if (room.myRole === CHAT_ROLE.BUYER) {
        return room.sellerId.trim();
    }

    return "";
}

function applyResolvedChatPeerName(room: ChatRoom, peerId: string, nickname?: string): ChatRoom {
    if (!peerId) {
        return room;
    }

    if (!isPlaceholderChatPeerName(room.peerName, peerId) && !nickname) {
        if (peerId === room.peerHandle) {
            return room;
        }

        return { ...room, peerHandle: peerId };
    }

    const resolved = nickname?.trim() || resolveChatPeerNameByMemberId(peerId);

    return {
        ...room,
        peerHandle: peerId,
        peerName: resolved || room.peerName.trim() || buildFallbackChatPeerName(peerId),
    };
}

export function enrichChatRoomPeerName(room: ChatRoom): ChatRoom {
    const peerId = resolveChatPeerMemberId(room);

    if (!peerId) {
        return room;
    }

    if (!isPlaceholderChatPeerName(room.peerName, peerId)) {
        if (peerId === room.peerHandle) {
            return room;
        }

        return { ...room, peerHandle: peerId };
    }

    const resolved = resolveChatPeerNameByMemberId(peerId);

    return {
        ...room,
        peerHandle: peerId,
        peerName: resolved || buildFallbackChatPeerName(peerId),
    };
}

export async function enrichChatRoomPeerNameAsync(room: ChatRoom): Promise<ChatRoom> {
    const withSync = enrichChatRoomPeerName(room);
    const peerId = resolveChatPeerMemberId(withSync);

    if (!peerId || !isPlaceholderChatPeerName(withSync.peerName, peerId)) {
        return withSync;
    }

    try {
        const nickname = await resolveMemberNickname(peerId);

        if (!nickname) {
            return withSync;
        }

        return applyResolvedChatPeerName(withSync, peerId, nickname);
    } catch {
        return withSync;
    }
}

export async function enrichChatRoomsPeerNameAsync(rooms: ChatRoom[]): Promise<ChatRoom[]> {
    const uniquePeerIds = [
        ...new Set(
            rooms
                .map((room) => {
                    const peerId = resolveChatPeerMemberId(room);

                    if (!peerId || !isPlaceholderChatPeerName(room.peerName, peerId)) {
                        return "";
                    }

                    return peerId;
                })
                .filter(Boolean),
        ),
    ];
    const nicknameByMemberId = new Map<string, string>();

    await Promise.all(
        uniquePeerIds.map(async (peerId) => {
            try {
                const nickname = await resolveMemberNickname(peerId);

                if (nickname) {
                    nicknameByMemberId.set(peerId, nickname);
                }
            } catch {
                // 닉네임 조회 실패는 해당 방만 플레이스홀더로 두고 목록은 반환한다.
            }
        }),
    );

    return rooms.map((room) => {
        const withSync = enrichChatRoomPeerName(room);
        const peerId = resolveChatPeerMemberId(withSync);

        if (!peerId) {
            return withSync;
        }

        return applyResolvedChatPeerName(withSync, peerId, nicknameByMemberId.get(peerId));
    });
}
