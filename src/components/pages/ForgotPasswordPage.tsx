"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ForgotPasswordForm } from "@/components/organisms/ForgotPasswordForm";
import { ForgotPasswordTemplate } from "@/components/templates/ForgotPasswordTemplate";
import {
    confirmForgotPasswordCode,
    resetForgotPassword,
    sendForgotPasswordCode,
} from "@/features/auth/api/ForgotPasswordApi";
import {
    CODE_TTL_MS,
    FORGOT_CODE_HINT,
    PASSWORD_HINT,
    formatCodeRemain,
    validateEmailInput,
    validateForgotCodeFormat,
    validatePasswordInput,
} from "@/features/auth/model/PasswordRule";

export function ForgotPasswordPage() {
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [emailHint, setEmailHint] = useState<string>();
    const [code, setCode] = useState("");
    const [codeHint, setCodeHint] = useState(FORGOT_CODE_HINT);
    const [sentAt, setSentAt] = useState<number>();
    const [clockMs, setClockMs] = useState(0);
    const [verificationToken, setVerificationToken] = useState("");
    const [password, setPassword] = useState("");
    const [passwordHint, setPasswordHint] = useState(PASSWORD_HINT);
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [confirmPassword, setConfirmPassword] = useState("");
    const [confirmPasswordHint, setConfirmPasswordHint] = useState<string>();
    const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [pending, setPending] = useState(false);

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
    const codeVerified = verificationToken !== "";

    function clearVerificationState(nextCodeHint = FORGOT_CODE_HINT) {
        setVerificationToken("");
        setSentAt(undefined);
        setCodeHint(nextCodeHint);
    }

    async function sendCode() {
        const nextEmailError = validateEmailInput(email);

        if (nextEmailError) {
            setEmailHint(nextEmailError);
            return;
        }

        if (pending) {
            return;
        }

        setPending(true);
        setEmailHint(undefined);
        setError("");
        setSuccess("");
        setVerificationToken("");

        try {
            const result = await sendForgotPasswordCode(email);

            if (!result.ok) {
                setSentAt(undefined);
                setEmailHint(result.message);
                return;
            }

            const sentMs = Date.now();
            setSentAt(sentMs);
            setClockMs(sentMs);
            setCode("");
            setCodeHint(`인증번호를 확인해 주세요. ${FORGOT_CODE_HINT}`);
        } finally {
            setPending(false);
        }
    }

    async function confirmCode() {
        if (sentAt === undefined) {
            setVerificationToken("");
            setCodeHint("인증번호를 먼저 발송해 주세요.");
            return;
        }

        if (Date.now() - sentAt > CODE_TTL_MS || remainMs === 0) {
            clearVerificationState("인증번호가 만료되었습니다. 다시 발송해 주세요.");
            return;
        }

        // 형식만 화면에서 확인하고, 오답·시도 횟수는 서버가 판정한다.
        const formatError = validateForgotCodeFormat(code);

        if (formatError) {
            setVerificationToken("");
            setCodeHint(formatError);
            return;
        }

        if (pending) {
            return;
        }

        setPending(true);
        setError("");
        setSuccess("");

        try {
            const result = await confirmForgotPasswordCode(email, code);

            if (!result.ok || !result.verificationToken) {
                setVerificationToken("");
                setCodeHint(result.ok ? "이메일 인증 응답에 증표가 없습니다." : result.message);

                if (!result.ok && result.requiresVerification) {
                    setSentAt(undefined);
                }

                return;
            }

            setVerificationToken(result.verificationToken);
            setCodeHint("인증 완료");
        } finally {
            setPending(false);
        }
    }

    async function submitReset() {
        if (!codeVerified) {
            setError("이메일 인증을 완료해 주세요.");
            return;
        }

        const nextPasswordError = validatePasswordInput(password);

        if (nextPasswordError) {
            setPasswordHint(nextPasswordError);
            setError("");
            return;
        }

        setPasswordHint(PASSWORD_HINT);

        if (confirmPassword === "") {
            setConfirmPasswordHint("비밀번호 확인을 입력해 주세요.");
            return;
        }

        if (password !== confirmPassword) {
            setConfirmPasswordHint("새 비밀번호와 확인이 일치하지 않아요.");
            return;
        }

        setConfirmPasswordHint(undefined);

        if (pending) {
            return;
        }

        setPending(true);
        setError("");
        setSuccess("");

        try {
            const result = await resetForgotPassword({
                email,
                password,
                verificationToken,
            });

            if (!result.ok) {
                setError(result.message);

                if (result.requiresVerification) {
                    clearVerificationState(
                        "이메일 인증이 필요합니다. 인증번호를 다시 발송해 주세요.",
                    );
                }

                return;
            }

            setPassword("");
            setConfirmPassword("");
            setVerificationToken("");
            setSuccess(
                result.stubbed
                    ? "화면 흐름 확인용으로 처리했습니다. 서버 비밀번호는 아직 바뀌지 않았어요. 로그인으로 이동합니다."
                    : "비밀번호를 변경했습니다. 로그인으로 이동합니다.",
            );
            window.setTimeout(() => {
                router.push("/login");
            }, 800);
        } finally {
            setPending(false);
        }
    }

    return (
        <ForgotPasswordTemplate description="가입 이메일로 인증번호를 보낸 뒤 새 비밀번호를 저장해요.">
            <ForgotPasswordForm
                email={email}
                emailHint={emailHint}
                code={code}
                codeHint={codeHint}
                codeRemainLabel={sentAt === undefined ? undefined : formatCodeRemain(remainMs)}
                codeVerified={codeVerified}
                password={password}
                passwordHint={passwordHint}
                passwordVisible={passwordVisible}
                confirmPassword={confirmPassword}
                confirmPasswordHint={confirmPasswordHint}
                confirmPasswordVisible={confirmPasswordVisible}
                error={error}
                success={success}
                pending={pending}
                onEmailChange={(value) => {
                    setEmail(value);
                    setEmailHint(undefined);
                    setVerificationToken("");
                    setSentAt(undefined);
                    setError("");
                    setSuccess("");
                }}
                onSendCode={() => {
                    void sendCode();
                }}
                onCodeChange={(value) => {
                    setCode(value);
                    setVerificationToken("");
                    setCodeHint(FORGOT_CODE_HINT);
                    setError("");
                    setSuccess("");
                }}
                onConfirmCode={() => {
                    void confirmCode();
                }}
                onPasswordChange={(value) => {
                    setPassword(value);
                    setPasswordHint(PASSWORD_HINT);
                    setConfirmPasswordHint(undefined);
                    setError("");
                    setSuccess("");
                }}
                onPasswordVisibleChange={setPasswordVisible}
                onConfirmPasswordChange={(value) => {
                    setConfirmPassword(value);
                    setConfirmPasswordHint(undefined);
                    setError("");
                    setSuccess("");
                }}
                onConfirmPasswordVisibleChange={setConfirmPasswordVisible}
                onSubmit={() => {
                    void submitReset();
                }}
            />
        </ForgotPasswordTemplate>
    );
}
