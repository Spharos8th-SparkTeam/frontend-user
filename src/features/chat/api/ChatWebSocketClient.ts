"use client";

import { Client, type IMessage, type StompSubscription } from "@stomp/stompjs";
import { readChatWebSocketAccessToken } from "@/features/chat/api/ReadChatWebSocketAccessToken";
import {
    buildChatRoomSubscribeDestination,
    normalizeChatRoomId,
} from "@/features/chat/model/ChatWebSocketPaths";

export type ChatWebSocketStatus = "idle" | "connecting" | "connected" | "disconnected";

export type ChatRoomMessageHandler = (payload: unknown, raw: IMessage) => void;

type RoomSubscription = {
    handlers: Set<ChatRoomMessageHandler>;
    stompSubscription: StompSubscription | null;
};

const RECONNECT_BEFORE_EXPIRY_MS = 60_000;
const MIN_RECONNECT_DELAY_MS = 3_000;
const MAX_RECONNECT_DELAY_MS = 60_000;
const MAX_FAILURES_BEFORE_PAUSE = 2;
const PAUSE_AFTER_FAILURES_MS = 5 * 60_000;

function readChatWebSocketUrl(): string | null {
    const url = process.env.NEXT_PUBLIC_CHAT_WS_URL?.trim();

    if (!url) {
        return null;
    }

    return url.replace(/\/$/, "");
}

function parseMessageBody(message: IMessage): unknown {
    const body = message.body;

    if (body.trim() === "") {
        return null;
    }

    try {
        return JSON.parse(body) as unknown;
    } catch {
        return body;
    }
}

class ChatWebSocketClient {
    private client: Client | null = null;
    private status: ChatWebSocketStatus = "idle";
    private wanted = false;
    // 의도적으로 닫는 클라이언트만 담는다. 교체된 새 연결의 재시도를 막지 않는다.
    private intentionallyClosedClients = new WeakSet<Client>();
    private connectInFlight = false;
    private failureCount = 0;
    private pausedUntilMs = 0;
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private expiryTimer: ReturnType<typeof setTimeout> | null = null;
    private roomSubscriptions = new Map<string, RoomSubscription>();
    private statusListeners = new Set<(status: ChatWebSocketStatus) => void>();

    getStatus(): ChatWebSocketStatus {
        return this.status;
    }

    subscribeStatus(listener: (status: ChatWebSocketStatus) => void): () => void {
        this.statusListeners.add(listener);
        listener(this.status);

        return () => {
            this.statusListeners.delete(listener);
        };
    }

    // 채팅 화면 진입 등에서 연결을 연다. 실패로 pause 중이면 조용히 건너뛴다.
    async connect(options?: { force?: boolean }): Promise<void> {
        this.wanted = true;

        if (options?.force) {
            this.failureCount = 0;
            this.pausedUntilMs = 0;
        }

        if (!options?.force && Date.now() < this.pausedUntilMs) {
            this.setStatus("disconnected");
            return;
        }

        await this.connectWithFreshToken();
    }

    // 로그아웃·채팅 이탈 시 연결을 닫고 재연결을 멈춘다.
    disconnect(): void {
        this.wanted = false;
        this.clearTimers();
        this.teardownClient();
        this.setStatus("disconnected");
    }

    // 다음 연결 시 처음부터 다시 시도할 수 있게 pause 상태를 지운다.
    resetReconnectPause(): void {
        this.failureCount = 0;
        this.pausedUntilMs = 0;
    }

    subscribeRoom(chatRoomId: string, handler: ChatRoomMessageHandler): () => void {
        const roomId = normalizeChatRoomId(chatRoomId);

        if (!roomId) {
            return () => undefined;
        }

        let entry = this.roomSubscriptions.get(roomId);

        if (!entry) {
            entry = { handlers: new Set(), stompSubscription: null };
            this.roomSubscriptions.set(roomId, entry);
        }

        entry.handlers.add(handler);
        this.ensureRoomSubscription(roomId);

        return () => {
            const current = this.roomSubscriptions.get(roomId);

            if (!current) {
                return;
            }

            current.handlers.delete(handler);

            if (current.handlers.size > 0) {
                return;
            }

            current.stompSubscription?.unsubscribe();
            this.roomSubscriptions.delete(roomId);
        };
    }

    private setStatus(next: ChatWebSocketStatus) {
        this.status = next;
        this.statusListeners.forEach((listener) => listener(next));
    }

    private clearTimers() {
        if (this.reconnectTimer !== null) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }

        if (this.expiryTimer !== null) {
            clearTimeout(this.expiryTimer);
            this.expiryTimer = null;
        }
    }

    private teardownClient() {
        const client = this.client;

        this.client = null;

        this.roomSubscriptions.forEach((entry) => {
            entry.stompSubscription?.unsubscribe();
            entry.stompSubscription = null;
        });

        if (!client) {
            return;
        }

        // 이 클라이언트 close만 무시한다. 새 연결의 intentionalClose와 섞지 않는다.
        this.intentionallyClosedClients.add(client);

        try {
            void Promise.resolve(client.deactivate()).finally(() => {
                this.intentionallyClosedClients.delete(client);
            });
        } catch {
            this.intentionallyClosedClients.delete(client);
        }
    }

    private async connectWithFreshToken(): Promise<void> {
        if (!this.wanted || this.connectInFlight) {
            return;
        }

        if (Date.now() < this.pausedUntilMs) {
            this.setStatus("disconnected");
            return;
        }

        const brokerURL = readChatWebSocketUrl();

        if (!brokerURL) {
            this.setStatus("disconnected");
            return;
        }

        this.connectInFlight = true;
        this.clearTimers();
        this.setStatus("connecting");

        try {
            let tokenResult: Awaited<ReturnType<typeof readChatWebSocketAccessToken>>;

            try {
                tokenResult = await readChatWebSocketAccessToken();
            } catch {
                this.setStatus("disconnected");
                return;
            }

            if (!this.wanted) {
                return;
            }

            if (!tokenResult.ok) {
                this.teardownClient();
                this.setStatus("disconnected");
                return;
            }

            this.teardownClient();

            const expiresAtMs = tokenResult.expiresAtMs;
            const client = new Client({
                brokerURL,
                connectHeaders: {
                    Authorization: tokenResult.authorization,
                },
                reconnectDelay: 0,
                onConnect: () => {
                    // 교체된 이전 클라이언트의 콜백은 무시한다.
                    if (!this.wanted || this.client !== client) {
                        return;
                    }

                    this.failureCount = 0;
                    this.pausedUntilMs = 0;
                    this.setStatus("connected");
                    this.roomSubscriptions.forEach((_, roomId) => {
                        this.ensureRoomSubscription(roomId);
                    });
                    this.scheduleExpiryReconnect(expiresAtMs);
                },
                onStompError: () => {
                    if (this.client !== client || this.intentionallyClosedClients.has(client)) {
                        return;
                    }

                    this.handleUnexpectedClose();
                },
                onWebSocketClose: () => {
                    if (this.client !== client || this.intentionallyClosedClients.has(client)) {
                        return;
                    }

                    this.handleUnexpectedClose();
                },
            });

            this.client = client;
            client.activate();
        } finally {
            this.connectInFlight = false;
        }
    }

    private handleUnexpectedClose() {
        if (!this.wanted) {
            this.setStatus("disconnected");
            return;
        }

        this.setStatus("disconnected");
        this.failureCount += 1;

        if (this.failureCount >= MAX_FAILURES_BEFORE_PAUSE) {
            // Gateway가 꺼져 있을 때 콘솔 에러·토큰 요청 폭주를 막는다.
            this.pausedUntilMs = Date.now() + PAUSE_AFTER_FAILURES_MS;
            return;
        }

        const delayMs = Math.min(
            MIN_RECONNECT_DELAY_MS * 2 ** (this.failureCount - 1),
            MAX_RECONNECT_DELAY_MS,
        );

        this.scheduleReconnect(delayMs);
    }

    private scheduleReconnect(delayMs: number) {
        if (!this.wanted || this.reconnectTimer !== null) {
            return;
        }

        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            void this.connectWithFreshToken();
        }, delayMs);
    }

    private scheduleExpiryReconnect(expiresAtMs: number | null) {
        if (this.expiryTimer !== null) {
            clearTimeout(this.expiryTimer);
            this.expiryTimer = null;
        }

        if (expiresAtMs === null) {
            return;
        }

        const delayMs = Math.max(
            expiresAtMs - Date.now() - RECONNECT_BEFORE_EXPIRY_MS,
            MIN_RECONNECT_DELAY_MS,
        );

        this.expiryTimer = setTimeout(() => {
            this.expiryTimer = null;

            if (!this.wanted) {
                return;
            }

            this.failureCount = 0;
            this.pausedUntilMs = 0;
            void this.connectWithFreshToken();
        }, delayMs);
    }

    private ensureRoomSubscription(chatRoomId: string) {
        const entry = this.roomSubscriptions.get(chatRoomId);
        const client = this.client;

        if (!entry || !client || !client.connected || entry.stompSubscription) {
            return;
        }

        const destination = buildChatRoomSubscribeDestination(chatRoomId);

        if (!destination) {
            return;
        }

        entry.stompSubscription = client.subscribe(destination, (message) => {
            const payload = parseMessageBody(message);
            entry.handlers.forEach((handler) => handler(payload, message));
        });
    }
}

const chatWebSocketClient = new ChatWebSocketClient();

export function connectChatWebSocket(options?: { force?: boolean }): Promise<void> {
    return chatWebSocketClient.connect(options);
}

export function disconnectChatWebSocket(): void {
    chatWebSocketClient.disconnect();
}

export function resetChatWebSocketReconnectPause(): void {
    chatWebSocketClient.resetReconnectPause();
}

export function getChatWebSocketStatus(): ChatWebSocketStatus {
    return chatWebSocketClient.getStatus();
}

export function subscribeChatWebSocketStatus(
    listener: (status: ChatWebSocketStatus) => void,
): () => void {
    return chatWebSocketClient.subscribeStatus(listener);
}

export function subscribeChatRoom(
    chatRoomId: string,
    handler: ChatRoomMessageHandler,
): () => void {
    return chatWebSocketClient.subscribeRoom(chatRoomId, handler);
}
