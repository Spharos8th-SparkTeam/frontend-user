"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { SocialProvider } from "@/components/molecules/SocialAuthGroup";
import type { SignUpAgreement, SignUpStep } from "@/components/organisms/SignUpForm";
import { SignUpTemplate } from "@/components/templates/SignUpTemplate";
import { loginWithEmail } from "@/features/auth/api/LoginApi";
import { beginGoogleSignup } from "@/features/auth/api/GoogleAuthActions";
import {
    confirmSignupCode,
    getSignupTermContent,
    sendSignupCode,
    signupWithEmail,
    type SignupTerm,
} from "@/features/auth/api/SignUpApi";
import { useMemberSession } from "@/features/auth/model/MemberSession";

const PASSWORD_HINT = "10~20자, 숫자·대문자·소문자·특수기호(! ~ - * ^) 중 3종류 이상";
const CODE_HINT = "인증번호는 6자리입니다.";
const CODE_TTL_MS = 10 * 60 * 1000;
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

function formatRemain(ms: number): string {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");

    return `남은 시간 ${minutes}:${seconds}`;
}

export function SignUpPage({ terms, termsMessage }: SignUpPageProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { loginWithProfile } = useMemberSession();
    const pending = useRef(false);
    const previewRequestRef = useRef(0);
    const [step, setStep] = useState<SignUpStep>(1);
    const [email, setEmail] = useState("");
    const [emailHint, setEmailHint] = useState<string>();
    const [sentTo, setSentTo] = useState("");
    const [sentAt, setSentAt] = useState<number>();
    const [clockMs, setClockMs] = useState(0);
    const [code, setCode] = useState("");
    const [codeHint, setCodeHint] = useState(CODE_HINT);
    const [verificationToken, setVerificationToken] = useState("");
    const [password, setPassword] = useState("");
    const [passwordHint, setPasswordHint] = useState(PASSWORD_HINT);
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [passwordConfirm, setPasswordConfirm] = useState("");
    const [passwordConfirmHint, setPasswordConfirmHint] = useState<string>();
    const [passwordConfirmVisible, setPasswordConfirmVisible] = useState(false);
    const [agreed, setAgreed] = useState<Record<string, boolean>>({});
    const [notice, setNotice] = useState(searchParams.get("socialError")?.trim() || undefined);
    const [socialId, setSocialId] = useState<SocialProvider>();
    const [socialError, setSocialError] = useState(false);
    const [previewId, setPreviewId] = useState<string>();
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewContent, setPreviewContent] = useState("");
    const [previewError, setPreviewError] = useState("");

    useEffect(() => {
        if (sentAt === undefined) {
            return;
        }

        const timer = window.setInterval(() => {
            setClockMs(Date.now());
        }, 1000);

        return () => window.clearInterval(timer);
    }, [sentAt]);

    const remainMs =
        sentAt === undefined ? 0 : Math.max(0, sentAt + CODE_TTL_MS - (clockMs || sentAt));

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

    async function openTermPreview(termsId: string) {
        const requestId = previewRequestRef.current + 1;
        previewRequestRef.current = requestId;
        setPreviewId(termsId);
        setPreviewContent("");
        setPreviewError("");
        setPreviewLoading(true);

        try {
            const result = await getSignupTermContent(termsId);

            if (previewRequestRef.current !== requestId) {
                return;
            }

            if (result.ok) {
                setPreviewContent(result.content);
                return;
            }

            setPreviewError(result.message);
        } catch (error) {
            if (previewRequestRef.current !== requestId) {
                return;
            }

            setPreviewError(
                error instanceof Error ? error.message : "약관 본문을 불러오지 못했습니다.",
            );
        } finally {
            if (previewRequestRef.current === requestId) {
                setPreviewLoading(false);
            }
        }
    }

    function closeTermPreview() {
        previewRequestRef.current += 1;
        setPreviewId(undefined);
        setPreviewLoading(false);
        setPreviewContent("");
        setPreviewError("");
    }

    function changeAllAgreements(checked: boolean) {
        const next: Record<string, boolean> = {};

        for (const term of terms) {
            next[term.termsId] = checked;
        }

        setAgreed(next);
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
                setSentAt(undefined);
                setEmailHint(result.message);
                return;
            }

            const sentMs = Date.now();
            setSentTo(email.trim());
            setSentAt(sentMs);
            setClockMs(sentMs);
            setCode("");
            setCodeHint("인증번호를 이메일로 보냈습니다.");
            setStep(2);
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
            setStep(3);
        } finally {
            pending.current = false;
        }
    }

    function goPasswordNext() {
        const nextPasswordError = passwordError(password);

        if (nextPasswordError) {
            setPasswordHint(nextPasswordError);
            return;
        }

        setPasswordHint(PASSWORD_HINT);

        if (!passwordConfirm) {
            setPasswordConfirmHint("비밀번호 확인을 입력해 주세요.");
            return;
        }

        if (passwordConfirm !== password) {
            setPasswordConfirmHint("비밀번호가 일치하지 않아요.");
            return;
        }

        setPasswordConfirmHint("비밀번호가 일치해요.");
        setStep(4);
    }

    async function submit() {
        if (verificationToken === "" || sentTo !== email.trim()) {
            setNotice("이메일 인증을 완료해 주세요.");
            setStep(2);
            return;
        }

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

            // 가입 201은 계정만 만든다. 토큰은 별도 로그인 200 Authorization 헤더로 받는다.
            // 자동 로그인 실패·통신 예외여도 계정은 이미 생겼으므로 완료 안내로 보낸다.
            try {
                const loginResult = await loginWithEmail(email, password);

                if (loginResult.ok) {
                    loginWithProfile({
                        email: loginResult.member.email,
                        name: loginResult.member.name,
                        memberId: loginResult.member.memberId,
                    });
                    setStep("done");
                    return;
                }

                setNotice(
                    `가입은 완료됐어요. 자동 로그인에 실패해 로그인해 주세요. ${loginResult.message}`,
                );
            } catch (error) {
                const detail =
                    error instanceof Error ? error.message : "자동 로그인에 실패했습니다.";

                setNotice(`가입은 완료됐어요. 자동 로그인에 실패해 로그인해 주세요. ${detail}`);
            }

            setStep("done");
        } finally {
            pending.current = false;
        }
    }

    async function submitSocial() {
        if (termsMessage || terms.length === 0) {
            setSocialError(true);
            return;
        }

        const requiredTerms = terms.filter((term) => term.required);

        if (requiredTerms.some((term) => agreed[term.termsId] !== true)) {
            setSocialError(true);
            return;
        }

        if (!socialId) {
            setSocialError(true);
            return;
        }

        if (socialId !== "google") {
            setSocialError(true);
            setNotice("Google 회원가입만 연결돼 있어요. 다른 소셜은 준비 중이에요.");
            return;
        }

        if (pending.current) {
            return;
        }

        pending.current = true;
        setSocialError(false);
        setNotice(undefined);

        try {
            const result = await beginGoogleSignup({
                agreements: terms.map((term) => ({
                    termsId: term.termsId,
                    agreed: agreed[term.termsId] === true,
                })),
            });

            // OAuth redirect가 성공하면 여기까지 오지 않는다.
            setNotice(result.message);
            setSocialError(true);
        } catch (error) {
            setNotice(
                error instanceof Error
                    ? error.message
                    : "Google 회원가입을 시작하지 못했어요. 다시 시도해 주세요.",
            );
            setSocialError(true);
        } finally {
            pending.current = false;
        }
    }

    const agreements: SignUpAgreement[] = terms.map((term) => ({
        id: term.termsId,
        label: agreementLabel(term),
        checked: agreed[term.termsId] === true,
        viewLabel: "자세히 보기",
        onChange: (checked) => changeAgreement(term.termsId, checked),
        onView: () => {
            void openTermPreview(term.termsId);
        },
    }));
    const requiredAgreements = agreements.filter((agreement) => {
        const term = terms.find((item) => item.termsId === agreement.id);

        return term?.required === true;
    });
    const allAgreed = terms.length > 0 && terms.every((term) => agreed[term.termsId] === true);
    const preview = agreements.find((agreement) => agreement.id === previewId);
    const socialName = socialId ? SOCIAL_NAME[socialId] : "";
    const shownNotice = notice ?? (step === 4 ? termsMessage : undefined);

    return (
        <SignUpTemplate
            form={{
                step,
                emailLabel: "이메일",
                email,
                emailPlaceholder: "이메일 주소를 입력해 주세요",
                emailHint,
                sendCodeLabel: "인증번호 받기 →",
                onEmailChange: changeEmail,
                onSendCode: () => {
                    void sendCode();
                },
                codeLabel: "인증번호",
                code,
                codeHint,
                codeRemainLabel: sentAt ? formatRemain(remainMs) : undefined,
                confirmCodeLabel: "인증번호 확인 →",
                onCodeChange: (value) => {
                    setCode(value);
                    setVerificationToken("");
                    setCodeHint(CODE_HINT);
                },
                onConfirmCode: () => {
                    void confirmCode();
                },
                onResendCode: () => {
                    void sendCode();
                },
                resendLabel: "다시 받기",
                editEmailLabel: "이메일 수정",
                onEditEmail: () => {
                    setStep(1);
                    setVerificationToken("");
                    setCode("");
                    setCodeHint(CODE_HINT);
                },
                passwordLabel: "비밀번호",
                password,
                passwordPlaceholder: "10~20자",
                passwordHint,
                passwordVisible,
                onPasswordVisibleChange: setPasswordVisible,
                onPasswordChange: (value) => {
                    setPassword(value);
                    setPasswordHint(PASSWORD_HINT);
                    setNotice(undefined);
                },
                passwordConfirmLabel: "비밀번호 확인",
                passwordConfirm,
                passwordConfirmPlaceholder: "비밀번호를 한 번 더 입력",
                passwordConfirmHint,
                passwordConfirmVisible,
                onPasswordConfirmVisibleChange: setPasswordConfirmVisible,
                onPasswordConfirmChange: (value) => {
                    setPasswordConfirm(value);
                    setPasswordConfirmHint(undefined);
                    setNotice(undefined);
                },
                onPasswordNext: goPasswordNext,
                passwordNextLabel: "다음으로 →",
                agreements,
                allAgreed,
                onAllAgreeChange: changeAllAgreements,
                allAgreeLabel: "전체 동의",
                notice: shownNotice,
                submitLabel: "동의하고 가입하기 →",
                onSubmit: () => {
                    void submit();
                },
                backLabel: "← 이전 단계",
                onBack: () => {
                    if (step === 2) {
                        setStep(1);
                        return;
                    }

                    if (step === 3) {
                        setStep(2);
                        return;
                    }

                    if (step === 4) {
                        setStep(3);
                    }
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
                    closeTermPreview();
                    setSocialError(false);
                    setSocialId(id);
                },
                doneTitle: "ReSpark에 오신 걸 환영해요!",
                doneDescription: notice?.startsWith("가입은 완료")
                    ? notice
                    : "회원가입이 완료되었어요. 이미 로그인되어 있으니 바로 취향을 만나보세요.",
                doneEmailLabel: "가입한 이메일",
                doneActionLabel: notice?.startsWith("가입은 완료")
                    ? "로그인하러 가기 →"
                    : "마켓으로 가기 →",
                doneCaption: "좋아하는 것들로 채워질 다음 이야기가 기다리고 있어요.",
                onDone: () => router.push(notice?.startsWith("가입은 완료") ? "/login" : "/"),
            }}
            socialTerms={{
                open: Boolean(socialId) || Boolean(preview),
                title: preview ? preview.label : "소셜 회원가입 약관 동의",
                description: preview
                    ? previewLoading
                        ? "약관 본문을 불러오는 중이에요."
                        : previewError || previewContent || "약관 본문이 없습니다."
                    : socialError
                      ? (notice ?? termsMessage ?? "필수 약관에 동의해 주세요.")
                      : `${socialName} 계정으로 가입하려면 필수 약관에 동의해 주세요. 동의하기 전에는 계정이 만들어지지 않습니다.`,
                agreements: preview ? [preview] : requiredAgreements,
                submitLabel: preview ? "확인" : "동의하고 가입하기",
                onSubmit: preview
                    ? closeTermPreview
                    : () => {
                          void submitSocial();
                      },
                onClose: () => {
                    closeTermPreview();
                    setSocialId(undefined);
                    setSocialError(false);
                },
            }}
        />
    );
}
