"use server";

// 회원 서비스는 브라우저 CORS를 열지 않는다. 가입 화면은 이 서버 함수로만 호출한다.
const USER_API_TIMEOUT_MS = 60_000;
const SIGNUP_PURPOSE = "SIGNUP";

export type SignupTerm = {
    termsId: string;
    title: string;
    required: boolean;
    versionLabel: string;
    contentUrl: string;
};

export type SignupActionResult =
    { ok: true; verificationToken?: string } | { ok: false; message: string };

type SignupAgreementInput = {
    termsId: string;
    agreed: boolean;
};

export async function getSignupTerms(): Promise<SignupTerm[]> {
    const body = await requestUserApi("/api/v1/terms");

    if (!Array.isArray(body)) {
        throw new Error("약관 응답 형식이 다릅니다.");
    }

    return body.map((item) => toSignupTerm(item));
}

export async function sendSignupCode(email: string): Promise<SignupActionResult> {
    return runSignupAction(async () => {
        await requestUserApi("/api/v1/email/verifications", {
            method: "POST",
            body: JSON.stringify({
                email: email.trim(),
                purpose: SIGNUP_PURPOSE,
            }),
        });

        return { ok: true };
    });
}

export async function confirmSignupCode(
    email: string,
    verificationCode: string,
): Promise<SignupActionResult> {
    return runSignupAction(async () => {
        const body = await requestUserApi("/api/v1/email/verifications", {
            method: "POST",
            body: JSON.stringify({
                email: email.trim(),
                purpose: SIGNUP_PURPOSE,
                verificationCode,
            }),
        });

        if (
            !isRecord(body) ||
            typeof body.verificationToken !== "string" ||
            body.verificationToken === ""
        ) {
            throw new Error("이메일 인증 응답에 증표가 없습니다.");
        }

        return { ok: true, verificationToken: body.verificationToken };
    });
}

export async function signupWithEmail(input: {
    email: string;
    password: string;
    verificationToken: string;
    agreements: SignupAgreementInput[];
}): Promise<SignupActionResult> {
    return runSignupAction(async () => {
        if (input.verificationToken.trim() === "") {
            return { ok: false, message: "이메일 인증을 완료해 주세요." };
        }

        await requestUserApi("/api/v1/auth/signup", {
            method: "POST",
            body: JSON.stringify({
                email: input.email.trim(),
                password: input.password,
                verificationToken: input.verificationToken,
                preferredLanguage: "ko",
                agreements: input.agreements,
            }),
        });

        return { ok: true };
    });
}

async function runSignupAction(
    action: () => Promise<SignupActionResult>,
): Promise<SignupActionResult> {
    try {
        return await action();
    } catch (error) {
        return {
            ok: false,
            message: error instanceof Error ? error.message : "회원 서비스 요청에 실패했습니다.",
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

async function requestUserApi(path: string, init?: RequestInit): Promise<unknown> {
    let response: Response;

    try {
        response = await fetch(`${readUserApiUrl()}${path}`, {
            ...init,
            cache: "no-store",
            signal: AbortSignal.timeout(USER_API_TIMEOUT_MS),
            headers: {
                Accept: "application/json",
                ...(init?.body ? { "Content-Type": "application/json" } : {}),
            },
        });
    } catch {
        throw new Error(`회원 서비스에 연결하지 못했습니다. ${path}`);
    }

    if (!response.ok) {
        const detail = await readErrorMessage(response);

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

function toSignupTerm(value: unknown): SignupTerm {
    if (
        !isRecord(value) ||
        typeof value.termsId !== "string" ||
        typeof value.title !== "string" ||
        typeof value.required !== "boolean"
    ) {
        throw new Error("약관 응답 형식이 다릅니다.");
    }

    return {
        termsId: value.termsId,
        title: value.title,
        required: value.required,
        versionLabel: typeof value.versionLabel === "string" ? value.versionLabel : "",
        contentUrl: typeof value.contentUrl === "string" ? value.contentUrl : "",
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}
