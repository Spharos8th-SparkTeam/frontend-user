import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const NICKNAME_DIR = path.join(DATA_DIR, "chat-peer-nicknames");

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

        const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as { nickname?: unknown };
        const nickname =
            typeof parsed.nickname === "string" && parsed.nickname.trim() !== ""
                ? parsed.nickname.trim()
                : undefined;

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

    fs.mkdirSync(NICKNAME_DIR, { recursive: true });
    const filePath = nicknameFilePath(id);
    const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

    fs.writeFileSync(tempPath, `${JSON.stringify({ nickname: name }, null, 4)}\n`, "utf8");
    fs.renameSync(tempPath, filePath);
}
