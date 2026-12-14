"use server";

// 회원 서비스는 브라우저 CORS를 열지 않는다. 가입 화면은 이 서버 함수로만 호출한다.
// feature/6-emailLogIn 기준: 약관 contentUrl, 인증 발송 201/확인 200+verificationToken, 가입 201(토큰 없음).

import { isRecord, readUuidString, requestUserApi } from "@/features/auth/api/UserApiClient";

// 약관 HTML CDN이 없으면 빨리 실패하고 가입 화면을 연다.
const TERM_CONTENT_TIMEOUT_MS = 3_000;
const SIGNUP_PURPOSE = "SIGNUP";
const SOCIAL_SIGNUP_PURPOSE = "SOCIAL_SIGNUP";

export type SignupTerm = {
    termsId: string;
    termsCode?: string;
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

    // 목록만 바로 보여 주고, 본문 HTML은 자세히 보기에서 따로 읽는다.
    return body.map((item) => toSignupTerm(item));
}

export type SignupTermContentResult =
    { ok: true; content: string } | { ok: false; message: string };

export async function getSignupTermContent(termsId: string): Promise<SignupTermContentResult> {
    const trimmedId = termsId.trim();

    if (trimmedId === "") {
        return { ok: false, message: "약관을 찾지 못했습니다." };
    }

    try {
        const terms = await getSignupTerms();
        const term = terms.find((item) => item.termsId === trimmedId);

        if (!term) {
            return { ok: false, message: "약관을 찾지 못했습니다." };
        }

        const loaded = await withTermContent(term);

        if (loaded.content.trim() !== "") {
            return { ok: true, content: loaded.content };
        }

        return {
            ok: false,
            message: loaded.contentMessage ?? "약관 본문을 불러오지 못했습니다.",
        };
    } catch (error) {
        return {
            ok: false,
            message: error instanceof Error ? error.message : "약관 본문을 불러오지 못했습니다.",
        };
    }
}

export async function sendSignupCode(email: string): Promise<SignupActionResult> {
    return runSignupAction(async () => {
        // verificationCode 필드를 넣지 않아야 발송(201)이다. 빈 문자열도 확인으로 본다.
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

// Google 소셜 가입에서 자체 이메일 확인이 필요할 때 쓴다. SIGNUP 증표와 바꿔 쓸 수 없다.
export async function sendSocialSignupCode(email: string): Promise<SignupActionResult> {
    return runSignupAction(async () => {
        await requestUserApi("/api/v1/email/verifications", {
            method: "POST",
            body: JSON.stringify({
                email: email.trim(),
                purpose: SOCIAL_SIGNUP_PURPOSE,
            }),
        });

        return { ok: true };
    });
}

export async function confirmSocialSignupCode(
    email: string,
    verificationCode: string,
): Promise<SignupActionResult> {
    return runSignupAction(async () => {
        const body = await requestUserApi("/api/v1/email/verifications", {
            method: "POST",
            body: JSON.stringify({
                email: email.trim(),
                purpose: SOCIAL_SIGNUP_PURPOSE,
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

        // 가입 201은 계정만 만든다. Authorization 토큰은 없다.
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

function toSignupMember(value: unknown, fallbackEmail: string): SignupMember {
    const email =
        isRecord(value) && typeof value.email === "string" && value.email.trim() !== ""
            ? value.email.trim()
            : fallbackEmail.trim();
    const name =
        isRecord(value) && typeof value.nickname === "string" && value.nickname.trim() !== ""
            ? value.nickname.trim()
            : email;
    const memberId = isRecord(value) ? readUuidString(value.userId) : undefined;

    return { email, name, memberId };
}

function toSignupTerm(value: unknown): SignupTerm {
    if (!isRecord(value)) {
        throw new Error("약관 응답 형식이 다릅니다.");
    }

    const termsId = readUuidString(value.termsId);
    const title = typeof value.title === "string" ? value.title.trim() : "";

    if (!termsId || title === "" || typeof value.required !== "boolean") {
        throw new Error("약관 응답 형식이 다릅니다.");
    }

    const required = value.required;

    return {
        termsId,
        termsCode: typeof value.termsCode === "string" ? value.termsCode : undefined,
        title,
        required,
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
