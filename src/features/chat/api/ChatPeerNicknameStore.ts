import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const NICKNAME_DIR = path.join(DATA_DIR, "chat-peer-nicknames");
const NICKNAME_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function nicknameFilePath(memberId: string): string {
    return path.join(NICKNAME_DIR, `${encodeURIComponent(memberId)}.json`);
}

export function readCachedChatPeerNickname(memberId: string): string | undefined {
    const id = memberId.trim();

    if (!id) {
        return undefined;
    }

    try {
        const filePath = nicknameFilePath(id);

        if (!fs.existsSync(filePath)) {
            return undefined;
        }

        const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
            nickname?: unknown;
            cachedAt?: unknown;
        };
        const nickname =
            typeof parsed.nickname === "string" && parsed.nickname.trim() !== ""
                ? parsed.nickname.trim()
                : undefined;
        const cachedAt = typeof parsed.cachedAt === "number" ? parsed.cachedAt : undefined;

        // 만료·구형식 캐시는 버리고 공개 프로필을 다시 조회한다.
        if (!nickname || cachedAt === undefined || Date.now() - cachedAt > NICKNAME_CACHE_TTL_MS) {
            return undefined;
        }

        return nickname;
    } catch {
        return undefined;
    }
}

export function writeCachedChatPeerNickname(memberId: string, nickname: string): void {
    const id = memberId.trim();
    const name = nickname.trim();

    if (!id || !name) {
        return;
    }

    try {
        fs.mkdirSync(NICKNAME_DIR, { recursive: true });
        const filePath = nicknameFilePath(id);
        const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

        fs.writeFileSync(
            tempPath,
            `${JSON.stringify({ nickname: name, cachedAt: Date.now() }, null, 4)}\n`,
            "utf8",
        );
        fs.renameSync(tempPath, filePath);
    } catch {
        // 닉네임 캐시는 부가 기능이라, 저장 실패가 채팅 목록·생성을 막지 않게 한다.
    }
}
