"use server";

// 회원 서비스는 브라우저 CORS를 열지 않는다. 가입 화면은 이 서버 함수로만 호출한다.
const USER_API_TIMEOUT_MS = 60_000;
// 약관 HTML CDN이 없으면 빨리 실패하고 가입 화면을 연다.
const TERM_CONTENT_TIMEOUT_MS = 3_000;
const SIGNUP_PURPOSE = "SIGNUP";

export type SignupTerm = {
    termsId: string;
    title: string;
    required: boolean;
    versionLabel: string;
    contentUrl: string;
    content: string;
    contentMessage?: string;
};

export type SignupMember = {
    email: string;
    name: string;
    memberId?: string;
};

export type SignupActionResult =
    | { ok: true; verificationToken?: string; member?: SignupMember }
    | { ok: false; message: string };

type SignupAgreementInput = {
    termsId: string;
    agreed: boolean;
};

export async function getSignupTerms(): Promise<SignupTerm[]> {
    const body = await requestUserApi("/api/v1/terms");

    if (!Array.isArray(body)) {
        throw new Error("약관 응답 형식이 다릅니다.");
    }

    return Promise.all(body.map(async (item) => withTermContent(toSignupTerm(item))));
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

        const body = await requestUserApi("/api/v1/auth/signup", {
            method: "POST",
            body: JSON.stringify({
                email: input.email.trim(),
                password: input.password,
                verificationToken: input.verificationToken,
                preferredLanguage: "ko",
                agreements: input.agreements,
            }),
        });

        return { ok: true, member: toSignupMember(body, input.email) };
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

function toSignupMember(value: unknown, fallbackEmail: string): SignupMember {
    const email =
        isRecord(value) && typeof value.email === "string" && value.email.trim() !== ""
            ? value.email.trim()
            : fallbackEmail.trim();
    const name =
        isRecord(value) && typeof value.nickname === "string" && value.nickname.trim() !== ""
            ? value.nickname.trim()
            : email;
    const memberId =
        isRecord(value) && typeof value.userId === "string" && value.userId.trim() !== ""
            ? value.userId.trim()
            : undefined;

    return { email, name, memberId };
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
        content: "",
    };
}

// 약관 API는 본문 대신 HTML 주소만 준다. 동의 화면에 보일 글은 그 주소에서 읽는다.
async function withTermContent(term: SignupTerm): Promise<SignupTerm> {
    if (term.contentUrl.trim() === "") {
        return { ...term, contentMessage: "약관 본문 주소가 없습니다." };
    }

    try {
        const response = await fetch(term.contentUrl, {
            cache: "no-store",
            signal: AbortSignal.timeout(TERM_CONTENT_TIMEOUT_MS),
        });

        if (!response.ok) {
            return { ...term, contentMessage: `약관 본문 응답 ${response.status}` };
        }

        const content = textFromHtml(await response.text());

        if (content === "") {
            return { ...term, contentMessage: "약관 본문이 비어 있습니다." };
        }

        return { ...term, content };
    } catch {
        return { ...term, contentMessage: "약관 본문을 불러오지 못했습니다." };
    }
}

function textFromHtml(html: string): string {
    const withoutBlocks = html
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "");
    const withBreaks = withoutBlocks
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/p>/gi, "\n\n")
        .replace(/<\/h[1-6]>/gi, "\n\n")
        .replace(/<\/li>/gi, "\n");
    const text = withBreaks
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");

    return text
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}
