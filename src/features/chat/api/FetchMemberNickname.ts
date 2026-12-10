import "server-only";

import { SignJWT } from "jose";
import {
    isRecord,
    readUserApiUrl,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import {
    readCachedChatPeerNickname,
    writeCachedChatPeerNickname,
} from "@/features/chat/api/ChatPeerNicknameStore";
import { readSellerPublicProfile } from "@/features/product/api/SellerPublicProfileStore";

const NICKNAME_LOOKUP_TTL = "60s";
const JWT_SECRET_MIN_BYTES = 32;

function isStandardBase64(value: string): boolean {
    if (value.length === 0 || /\s/.test(value)) {
        return false;
    }

    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
        return false;
    }

    if (value.includes("=")) {
        return value.length % 4 === 0;
    }

    return value.length % 4 !== 1;
}

function readJwtSecretKey(): Uint8Array | undefined {
    const value = process.env.JWT_SECRET_BASE64?.trim();

    if (!value || !isStandardBase64(value)) {
        return undefined;
    }

    const decoded = Buffer.from(value, "base64");

    if (decoded.length < JWT_SECRET_MIN_BYTES) {
        return undefined;
    }

    return new Uint8Array(decoded);
}

function readNicknameFromProfileBody(body: unknown): string | undefined {
    if (!isRecord(body)) {
        return undefined;
    }

    const nickname =
        typeof body.nickname === "string" && body.nickname.trim() !== ""
            ? body.nickname.trim()
            : undefined;

    return nickname;
}

// 공개 닉네임 API가 없어, BFF가 회원 서비스와 같은 JWT 비밀로 짧은 조회 토큰을 만들어
// nickname 필드만 읽는다. 이메일 등 다른 필드는 반환하지 않는다.
async function fetchNicknameFromMemberService(memberId: string): Promise<string | undefined> {
    const secret = readJwtSecretKey();
    const issuer = process.env.JWT_ISSUER?.trim();
    const audience = process.env.JWT_AUDIENCE?.trim();

    if (!secret || !issuer || !audience) {
        return undefined;
    }

    let authorization: string;

    try {
        const token = await new SignJWT({})
            .setProtectedHeader({ alg: "HS256" })
            .setSubject(memberId)
            .setIssuer(issuer)
            .setAudience(audience)
            .setIssuedAt()
            .setExpirationTime(NICKNAME_LOOKUP_TTL)
            .sign(secret);

        authorization = `Bearer ${token}`;
    } catch {
        return undefined;
    }

    try {
        // USER_API_URL이 없으면 조회를 건너뛴다.
        readUserApiUrl();
    } catch {
        return undefined;
    }

    try {
        const response = await requestUserApiResponse(`/api/v1/users/${encodeURIComponent(memberId)}`, {
            method: "GET",
            headers: {
                Authorization: authorization,
            },
        });

        if (!response.ok) {
            return undefined;
        }

        const text = await response.text();
        const body = text.trim() === "" ? undefined : (JSON.parse(text) as unknown);

        return readNicknameFromProfileBody(body);
    } catch {
        return undefined;
    }
}

export async function resolveMemberNickname(memberId: string): Promise<string | undefined> {
    const id = memberId.trim();

    if (!id) {
        return undefined;
    }

    const cached = readCachedChatPeerNickname(id);

    if (cached) {
        return cached;
    }

    const publicName = readSellerPublicProfile(id)?.name?.trim();

    if (publicName) {
        writeCachedChatPeerNickname(id, publicName);
        return publicName;
    }

    const fromMemberService = await fetchNicknameFromMemberService(id);

    if (fromMemberService) {
        writeCachedChatPeerNickname(id, fromMemberService);
        return fromMemberService;
    }

    return undefined;
}

export function rememberChatPeerNickname(memberId: string, nickname: string): void {
    const id = memberId.trim();
    const name = nickname.trim();

    if (!id || !name || /^회원 [0-9a-f]{8}$/i.test(name) || name === "상대") {
        return;
    }

    writeCachedChatPeerNickname(id, name);
}
