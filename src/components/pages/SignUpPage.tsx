"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SocialProvider } from "@/components/molecules/SocialAuthGroup";
import type { SignUpAgreement } from "@/components/organisms/SignUpForm";
import { SignUpTemplate } from "@/components/templates/SignUpTemplate";
import {
    confirmSignupCode,
    sendSignupCode,
    signupWithEmail,
    type SignupTerm,
} from "@/features/auth/api/SignUpApi";
import { useMemberSession } from "@/features/auth/model/MemberSession";

const PASSWORD_HINT = "10~20자, 숫자·대문자·소문자·특수기호(! ~ - * ^) 중 3종류 이상";
const CODE_HINT = "인증번호는 6자리입니다.";
const SOCIAL_NAME: Record<SocialProvider, string> = {
    line: "LINE",
    google: "Google",
    x: "X",
    apple: "Apple",
};

type SignUpPageProps = {
    terms: SignupTerm[];
    termsMessage?: string;
};

function emailError(email: string): string | undefined {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return "이메일 형식을 확인해 주세요.";
    }

    return undefined;
}

function passwordError(password: string): string | undefined {
    if (password.length < 10 || password.length > 20) {
        return "비밀번호는 10~20자로 입력해 주세요.";
    }

    if (!/^[A-Za-z0-9!~*^-]+$/.test(password)) {
        return "특수기호는 ! ~ - * ^ 만 사용할 수 있어요.";
    }

    const kinds = [/\d/, /[A-Z]/, /[a-z]/, /[!~*^-]/].filter((pattern) => pattern.test(password));

    if (kinds.length < 3) {
        return "숫자, 대문자, 소문자, 특수기호(! ~ - * ^) 중 3종류 이상을 조합해 주세요.";
    }

    return undefined;
}

function agreementLabel(term: SignupTerm): string {
    return `${term.required ? "[필수]" : "[선택]"} ${term.title}`;
}

export function SignUpPage({ terms, termsMessage }: SignUpPageProps) {
    const router = useRouter();
    const { loginWithProfile } = useMemberSession();
    const pending = useRef(false);
    const [email, setEmail] = useState("");
    const [emailHint, setEmailHint] = useState<string>();
    const [sentTo, setSentTo] = useState("");
    const [code, setCode] = useState("");
    const [codeHint, setCodeHint] = useState(CODE_HINT);
    const [verificationToken, setVerificationToken] = useState("");
    const [password, setPassword] = useState("");
    const [passwordHint, setPasswordHint] = useState(PASSWORD_HINT);
    const [passwordConfirm, setPasswordConfirm] = useState("");
    const [passwordConfirmHint, setPasswordConfirmHint] = useState<string>();
    const [agreed, setAgreed] = useState<Record<string, boolean>>({});
    const [notice, setNotice] = useState<string>();
    const [socialId, setSocialId] = useState<SocialProvider>();
    const [socialError, setSocialError] = useState(false);
    const [previewId, setPreviewId] = useState<string>();

    function changeEmail(value: string) {
        setEmail(value);
        setEmailHint(undefined);
        setVerificationToken("");
        setNotice(undefined);
    }

    function changeAgreement(termsId: string, checked: boolean) {
        setAgreed((current) => ({ ...current, [termsId]: checked }));
        setNotice(undefined);
    }

    async function sendCode() {
        const message = emailError(email);

        if (message) {
            setEmailHint(message);
            return;
        }

        if (pending.current) {
            return;
        }

        pending.current = true;
        setEmailHint(undefined);
        setVerificationToken("");
        setNotice(undefined);

        try {
            const result = await sendSignupCode(email);

            if (!result.ok) {
                setSentTo("");
                setCodeHint(result.message);
                return;
            }

            setSentTo(email.trim());
            setCodeHint("인증번호를 이메일로 보냈습니다.");
        } finally {
            pending.current = false;
        }
    }

    async function confirmCode() {
        if (sentTo !== email.trim()) {
            setVerificationToken("");
            setCodeHint("인증번호를 먼저 발송해 주세요.");
            return;
        }

        if (!/^\d{6}$/.test(code)) {
            setVerificationToken("");
            setCodeHint("인증번호는 6자리 숫자로 입력해 주세요.");
            return;
        }

        if (pending.current) {
            return;
        }

        pending.current = true;
        setNotice(undefined);

        try {
            const result = await confirmSignupCode(email, code);

            if (!result.ok || !result.verificationToken) {
                setVerificationToken("");
                setCodeHint(result.ok ? "이메일 인증 응답에 증표가 없습니다." : result.message);
                return;
            }

            setVerificationToken(result.verificationToken);
            setCodeHint("인증 완료");
        } finally {
            pending.current = false;
        }
    }

    async function submit() {
        const nextEmailError = emailError(email);

        if (nextEmailError) {
            setEmailHint(nextEmailError);
            setNotice(undefined);
            return;
        }

        setEmailHint(undefined);

        if (verificationToken === "" || sentTo !== email.trim()) {
            setNotice("이메일 인증을 완료해 주세요.");
            return;
        }

        const nextPasswordError = passwordError(password);

        if (nextPasswordError) {
            setPasswordHint(nextPasswordError);
            setNotice(undefined);
            return;
        }

        setPasswordHint(PASSWORD_HINT);

        if (!passwordConfirm) {
            setPasswordConfirmHint("비밀번호 확인을 입력해 주세요.");
            setNotice(undefined);
            return;
        }

        if (passwordConfirm !== password) {
            setPasswordConfirmHint("비밀번호가 일치하지 않아요.");
            setNotice(undefined);
            return;
        }

        setPasswordConfirmHint(undefined);

        if (termsMessage || terms.length === 0) {
            setNotice(termsMessage ?? "시행 중인 약관이 없습니다.");
            return;
        }

        const requiredTerms = terms.filter((term) => term.required);

        if (requiredTerms.some((term) => agreed[term.termsId] !== true)) {
            setNotice("필수 약관에 동의해 주세요.");
            return;
        }

        if (pending.current) {
            return;
        }

        pending.current = true;
        setNotice(undefined);

        try {
            const result = await signupWithEmail({
                email,
                password,
                verificationToken,
                agreements: terms.map((term) => ({
                    termsId: term.termsId,
                    agreed: agreed[term.termsId] === true,
                })),
            });

            if (!result.ok) {
                setNotice(result.message);
                return;
            }

            // 가입 응답 프로필로 세션을 만든다. JWT 로그인 API는 후속이다.
            if (result.member) {
                loginWithProfile(result.member);
            } else {
                loginWithProfile({ email: email.trim(), name: email.trim() });
            }

            router.push("/");
        } finally {
            pending.current = false;
        }
    }

    function submitSocial() {
        if (termsMessage || terms.length === 0) {
            setSocialError(true);
            return;
        }

        const requiredTerms = terms.filter((term) => term.required);

        if (requiredTerms.some((term) => agreed[term.termsId] !== true)) {
            setSocialError(true);
            return;
        }

        setSocialError(false);
        setSocialId(undefined);
        router.push("/");
    }

    const agreements: SignUpAgreement[] = terms.map((term) => ({
        id: term.termsId,
        label: agreementLabel(term),
        checked: agreed[term.termsId] === true,
        viewLabel: "보기",
        onChange: (checked) => changeAgreement(term.termsId, checked),
        onView: () => setPreviewId(term.termsId),
        content: term.content,
        contentMessage: term.contentMessage,
        contentUrl: term.contentUrl,
    }));
    const requiredAgreements = agreements.filter((agreement) => {
        const term = terms.find((item) => item.termsId === agreement.id);

        return term?.required === true;
    });
    const preview = agreements.find((agreement) => agreement.id === previewId);
    const previewTerm = terms.find((term) => term.termsId === previewId);
    const socialName = socialId ? SOCIAL_NAME[socialId] : "";
    const shownNotice = notice ?? termsMessage;

    return (
        <SignUpTemplate
            intro={{
                title: "ReSpark에 가입하기",
                description: "이메일과 비밀번호만 있으면 돼요. 닉네임은 자동으로 만들어집니다.",
            }}
            form={{
                emailLabel: "이메일",
                email,
                emailPlaceholder: "example@example.com",
                emailHint,
                sendCodeLabel: "인증번호 발송",
                onEmailChange: changeEmail,
                onSendCode: () => {
                    void sendCode();
                },
                codeLabel: "인증번호",
                code,
                codePlaceholder: "6자리",
                codeHint,
                confirmCodeLabel: "인증 확인",
                onCodeChange: (value) => {
                    setCode(value);
                    setVerificationToken("");
                },
                onConfirmCode: () => {
                    void confirmCode();
                },
                passwordLabel: "비밀번호",
                password,
                passwordPlaceholder: "10~20자",
                passwordHint,
                onPasswordChange: (value) => {
                    setPassword(value);
                    setPasswordHint(PASSWORD_HINT);
                    setNotice(undefined);
                },
                passwordConfirmLabel: "비밀번호 확인",
                passwordConfirm,
                passwordConfirmPlaceholder: "비밀번호를 한 번 더 입력",
                passwordConfirmHint,
                onPasswordConfirmChange: (value) => {
                    setPasswordConfirm(value);
                    setPasswordConfirmHint(undefined);
                    setNotice(undefined);
                },
                agreements,
                notice: shownNotice,
                submitLabel: "완료",
                onSubmit: () => {
                    void submit();
                },
                accountLabel: "이미 계정이 있으신가요?",
                loginHref: "/login",
                loginLabel: "로그인",
                socialTitle: "또는 소셜 계정으로 가입하기",
                socialOptions: [
                    { id: "line", label: "LINE으로 계속하기" },
                    { id: "google", label: "Google로 계속하기" },
                    { id: "x", label: "X로 계속하기" },
                    { id: "apple", label: "Apple로 계속하기" },
                ],
                onSelectSocial: (id) => {
                    setPreviewId(undefined);
                    setSocialError(false);
                    setSocialId(id);
                },
            }}
            socialTerms={{
                open: Boolean(socialId) || Boolean(preview),
                title: preview ? preview.label : "소셜 회원가입 약관 동의",
                description: previewTerm
                    ? previewTerm.content ||
                      `${previewTerm.contentMessage ?? "약관 본문이 없습니다."}${previewTerm.contentUrl ? ` ${previewTerm.contentUrl}` : ""}`
                    : socialError
                      ? (termsMessage ?? "필수 약관에 동의해 주세요.")
                      : `${socialName} 계정으로 가입하려면 필수 약관에 동의해 주세요. 동의하기 전에는 계정이 만들어지지 않습니다.`,
                agreements: preview ? [preview] : requiredAgreements,
                submitLabel: preview ? "확인" : "동의하고 가입하기",
                onSubmit: preview ? () => setPreviewId(undefined) : submitSocial,
                onClose: () => {
                    setPreviewId(undefined);
                    setSocialId(undefined);
                    setSocialError(false);
                },
            }}
        />
    );
}
