// 회원 서비스 공통 fetch. 서버 전용 모듈에서만 import 한다.

const USER_API_TIMEOUT_MS = 60_000;

export function readUserApiUrl(): string {
    const url = process.env.USER_API_URL?.trim().replace(/\/$/, "");

    if (!url) {
        throw new Error("USER_API_URL이 없습니다.");
    }

    return url;
}

export async function requestUserApi(path: string, init?: RequestInit): Promise<unknown> {
    let response: Response;

    try {
        response = await fetch(`${readUserApiUrl()}${path}`, {
            ...init,
            cache: "no-store",
            signal: AbortSignal.timeout(USER_API_TIMEOUT_MS),
            headers: {
                Accept: "application/json",
                ...(init?.body ? { "Content-Type": "application/json" } : {}),
                ...init?.headers,
            },
        });
    } catch {
        throw new Error(`회원 서비스에 연결하지 못했습니다. ${path}`);
    }

    if (!response.ok) {
        const detail = await readUserApiErrorMessage(response);

        throw new Error(detail ?? `회원 서비스 응답 ${response.status}. ${path}`);
    }

    if (response.status === 204) {
        return undefined;
    }

    const text = await response.text();

    if (text.trim() === "") {
        return undefined;
    }

    return JSON.parse(text) as unknown;
}

export async function requestUserApiResponse(
    path: string,
    init?: RequestInit,
): Promise<Response> {
    let response: Response;

    try {
        response = await fetch(`${readUserApiUrl()}${path}`, {
            ...init,
            cache: "no-store",
            signal: AbortSignal.timeout(USER_API_TIMEOUT_MS),
            headers: {
                Accept: "application/json",
                ...(init?.body ? { "Content-Type": "application/json" } : {}),
                ...init?.headers,
            },
        });
    } catch {
        throw new Error(`회원 서비스에 연결하지 못했습니다. ${path}`);
    }

    return response;
}

export async function readUserApiErrorMessage(
    response: Response,
): Promise<string | undefined> {
    try {
        const body: unknown = await response.json();

        if (!isRecord(body)) {
            return undefined;
        }

        // 회원 서비스 ErrorResponseDto: timestamp, status, code, message
        if (typeof body.message === "string" && body.message.trim() !== "") {
            return body.message.trim();
        }

        if (typeof body.detail === "string" && body.detail.trim() !== "") {
            return body.detail.trim();
        }

        // Spring 기본 500 본문: error, path
        if (typeof body.error === "string" && body.error.trim() !== "") {
            return body.error.trim();
        }
    } catch {
        return undefined;
    }

    return undefined;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

export function readUuidString(value: unknown): string | undefined {
    if (typeof value === "string" && value.trim() !== "") {
        return value.trim();
    }

    return undefined;
}
