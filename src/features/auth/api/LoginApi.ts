"use server";

// 회원 서비스는 브라우저 CORS를 열지 않는다. 로그인은 이 서버 함수로만 호출한다.
// feature/6-emailLogIn: 액세스 토큰은 본문이 아니라 Authorization 응답 헤더의 Bearer 값이다.
// 토큰은 HttpOnly 쿠키에만 두고, 클라이언트에는 표시용 프로필만 반환한다.

import { setAuthSession } from "@/features/auth/api/AuthSessionCookie";
import {
    isRecord,
    readUserApiErrorMessage,
    readUuidString,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";

export type LoginMember = {
    email: string;
    name: string;
    memberId: string;
};

export type LoginActionResult =
    | { ok: true; member: LoginMember }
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

        const response = await requestUserApiResponse("/api/v1/auth/login", {
            method: "POST",
            body: JSON.stringify({
                email: trimmedEmail,
                password,
            }),
        });

        if (!response.ok) {
            const detail = await readUserApiErrorMessage(response);

            return {
                ok: false,
                message: detail ?? `회원 서비스 응답 ${response.status}. /api/v1/auth/login`,
            };
        }

        // 명세: 헤더 값 전체(Bearer 포함)를 저장하고, 다음 요청에 그대로 넣는다.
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

        await setAuthSession(authorization, member.memberId);

        return { ok: true, member };
    } catch (error) {
        return {
            ok: false,
            message: error instanceof Error ? error.message : "로그인에 실패했습니다.",
        };
    }
}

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
    if (!isRecord(value)) {
        return undefined;
    }

    const memberId = readUuidString(value.userId);

    if (!memberId) {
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
        memberId,
    };
}
