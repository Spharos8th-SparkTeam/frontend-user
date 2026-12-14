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
