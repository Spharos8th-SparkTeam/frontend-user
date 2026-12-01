"use server";

// 회원 서비스는 브라우저 CORS를 열지 않는다. 로그인은 이 서버 함수로만 호출한다.
// 액세스 토큰은 응답 본문이 아니라 Authorization 헤더의 Bearer 값이다.

const USER_API_TIMEOUT_MS = 60_000;

export type LoginMember = {
    email: string;
    name: string;
    memberId: string;
};

export type LoginActionResult =
    | { ok: true; member: LoginMember; authorization: string }
    | { ok: false; message: string };

export async function loginWithEmail(
    email: string,
    password: string,
): Promise<LoginActionResult> {
    try {
        const trimmedEmail = email.trim();

        if (trimmedEmail === "" || password === "") {
            return { ok: false, message: "이메일과 비밀번호를 입력해 주세요." };
        }

        let response: Response;

        try {
            response = await fetch(`${readUserApiUrl()}/api/v1/auth/login`, {
                method: "POST",
                cache: "no-store",
                signal: AbortSignal.timeout(USER_API_TIMEOUT_MS),
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email: trimmedEmail,
                    password,
                }),
            });
        } catch {
            return { ok: false, message: "회원 서비스에 연결하지 못했습니다. /api/v1/auth/login" };
        }

        if (!response.ok) {
            const detail = await readErrorMessage(response);

            return {
                ok: false,
                message: detail ?? `회원 서비스 응답 ${response.status}. /api/v1/auth/login`,
            };
        }

        const authorization = readAuthorization(response.headers.get("Authorization"));

        if (!authorization) {
            return { ok: false, message: "로그인 응답에 액세스 토큰이 없습니다." };
        }

        const text = await response.text();
        const body = text.trim() === "" ? undefined : (JSON.parse(text) as unknown);
        const member = toLoginMember(body, trimmedEmail);

        if (!member) {
            return { ok: false, message: "로그인 응답 형식이 다릅니다." };
        }

        return { ok: true, member, authorization };
    } catch (error) {
        return {
            ok: false,
            message: error instanceof Error ? error.message : "로그인에 실패했습니다.",
        };
    }
}

function readUserApiUrl(): string {
    const url = process.env.USER_API_URL?.trim().replace(/\/$/, "");

    if (!url) {
        throw new Error("USER_API_URL이 없습니다.");
    }

    return url;
}

// 명세: 헤더 값 전체(Bearer 포함)를 저장하고, 다음 요청에 그대로 넣는다.
function readAuthorization(value: string | null): string | undefined {
    const authorization = value?.trim();

    if (!authorization || !authorization.toLowerCase().startsWith("bearer ")) {
        return undefined;
    }

    const token = authorization.slice("Bearer ".length).trim();

    if (token === "") {
        return undefined;
    }

    return `Bearer ${token}`;
}

function toLoginMember(value: unknown, fallbackEmail: string): LoginMember | undefined {
    if (!isRecord(value) || typeof value.userId !== "string" || value.userId.trim() === "") {
        return undefined;
    }

    const email =
        typeof value.email === "string" && value.email.trim() !== ""
            ? value.email.trim()
            : fallbackEmail;
    const name =
        typeof value.nickname === "string" && value.nickname.trim() !== ""
            ? value.nickname.trim()
            : email;

    return {
        email,
        name,
        memberId: value.userId.trim(),
    };
}

async function readErrorMessage(response: Response): Promise<string | undefined> {
    try {
        const body: unknown = await response.json();

        if (!isRecord(body)) {
            return undefined;
        }

        if (typeof body.message === "string" && body.message.trim() !== "") {
            return body.message;
        }

        if (typeof body.detail === "string" && body.detail.trim() !== "") {
            return body.detail;
        }
    } catch {
        return undefined;
    }

    return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}
