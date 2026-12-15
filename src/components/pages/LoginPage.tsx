"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "@/components/atoms/AppLink";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { Logo } from "@/components/atoms/Logo";
import { FormField } from "@/components/molecules/FormField";
import { PasswordField } from "@/components/molecules/PasswordField";
import type { SocialProvider } from "@/components/molecules/SocialAuthGroup";
import { beginGoogleLogin } from "@/features/auth/api/GoogleAuthActions";
import { readNextPath } from "@/features/auth/model/MemberPath";
import { useMemberSession } from "@/features/auth/model/MemberSession";

export function LoginPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { login, loginWithSocial } = useMemberSession();
    const queryEmail = searchParams.get("email")?.trim() ?? "";
    const queryPassword = searchParams.get("password") ?? "";
    const shouldAutoLogin = searchParams.get("auto") === "1";
    const [email, setEmail] = useState(queryEmail);
    const [password, setPassword] = useState(queryPassword);
    const [error, setError] = useState(() => {
        const socialError = searchParams.get("socialError")?.trim() ?? "";

        if (socialError !== "") {
            return socialError;
        }

        // 가입은 됐지만 자동 로그인만 실패한 경우 Google 로그인을 안내한다.
        if (searchParams.get("googleSignupDone") === "1") {
            return "가입은 완료됐어요. 아래에서 Google로 로그인해 주세요.";
        }

        return "";
    });
    const [pending, setPending] = useState(false);
    // Strict Mode 중복 실행과 쿼리 잔존 시 재시도를 막는다.
    const autoLoginStartedRef = useRef(false);

    async function loginWithCredentials(nextEmail: string, nextPassword: string) {
        if (!nextEmail.trim() || !nextPassword) {
            setError("이메일과 비밀번호를 입력해 주세요.");
            return false;
        }

        if (pending) {
            return false;
        }

        setPending(true);
        setError("");

        try {
            const result = await login(nextEmail.trim(), nextPassword);

            if (!result.ok) {
                setError(result.message);
                return false;
            }

            // replace로 이동해 히스토리에 email/password 쿼리가 남지 않게 한다.
            router.replace(readNextPath(searchParams.get("next")));
            return true;
        } catch (loginError) {
            setError(
                loginError instanceof Error
                    ? loginError.message
                    : "로그인에 실패했습니다. 다시 시도해 주세요.",
            );
            return false;
        } finally {
            setPending(false);
        }
    }

    useEffect(() => {
        if (!shouldAutoLogin || autoLoginStartedRef.current) {
            return;
        }

        if (!queryEmail || !queryPassword) {
            autoLoginStartedRef.current = true;
            setError("자동 로그인 정보가 올바르지 않아요. 이메일과 비밀번호를 확인해 주세요.");
            return;
        }

        autoLoginStartedRef.current = true;
        setEmail(queryEmail);
        setPassword(queryPassword);
        void loginWithCredentials(queryEmail, queryPassword);
        // 최초 QR 진입 시에만 한 번 시도한다.
        // eslint-disable-next-line react-hooks/exhaustive-deps -- auto login bootstrap
    }, [shouldAutoLogin, queryEmail, queryPassword]);

    async function submit() {
        await loginWithCredentials(email, password);
    }

    async function submitSocial(provider: SocialProvider) {
        if (pending) {
            return;
        }

        setPending(true);
        setError("");

        try {
            const googleResult = await beginGoogleLogin(searchParams.get("next") ?? undefined);

            if (googleResult.mode === "error") {
                setError(googleResult.message);
                return;
            }

            // OAuth 미설정 로컬에서만 데모 세션으로 이어진다.
            const demoResult = await loginWithSocial(provider);

            if (!demoResult.ok) {
                setError(demoResult.message);
                return;
            }

            router.replace(readNextPath(searchParams.get("next")));
        } catch (socialError) {
            setError(
                socialError instanceof Error
                    ? socialError.message
                    : "소셜 로그인에 실패했습니다. 다시 시도해 주세요.",
            );
        } finally {
            setPending(false);
        }
    }

    return (
        <div className="mx-auto w-full max-w-sm">
            <Logo />
            <h1 className="mt-8 text-2xl font-semibold tracking-tight text-foreground">로그인</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
                이메일로 들어오거나 Google 계정을 사용하세요.
            </p>
            <form
                className="mt-8 space-y-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    void submit();
                }}
            >
                <FormField id="login-email" label="이메일" required>
                    <Input
                        id="login-email"
                        variant="field"
                        type="email"
                        value={email}
                        placeholder="example@example.com"
                        onChange={setEmail}
                        disabled={pending && shouldAutoLogin}
                    />
                </FormField>
                <FormField id="login-password" label="비밀번호" required>
                    <PasswordField
                        id="login-password"
                        value={password}
                        placeholder="비밀번호"
                        onChange={setPassword}
                    />
                </FormField>
                <div className="flex justify-end">
                    <Link
                        href="/forgot"
                        className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                        비밀번호 찾기
                    </Link>
                </div>
                {error ? (
                    <p className="text-sm leading-6 text-[#9f2d2d]" role="alert">
                        {error}
                    </p>
                ) : null}
                <Button type="submit" className="h-11 w-full" disabled={pending}>
                    {pending ? "로그인 중" : "로그인"}
                </Button>
            </form>
            <div className="relative my-6">
                <div className="absolute inset-0 flex items-center" aria-hidden>
                    <span className="w-full border-t border-border" />
                </div>
                <p className="relative mx-auto w-fit bg-background px-3 text-xs text-muted-foreground">
                    또는
                </p>
            </div>
            <Button
                type="button"
                variant="secondary"
                className="h-11 w-full"
                disabled={pending}
                onClick={() => {
                    void submitSocial("google");
                }}
            >
                <GoogleMark />
                Google로 계속하기
            </Button>
            <p className="mt-8 text-center text-sm text-muted-foreground">
                계정이 없으신가요?{" "}
                <Link
                    href="/signup"
                    className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                    회원가입
                </Link>
            </p>
        </div>
    );
}

function GoogleMark() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden className="size-4">
            <path
                fill="#4285F4"
                d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"
            />
            <path
                fill="#34A853"
                d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1C3.4 21.3 7.4 24 12 24z"
            />
            <path
                fill="#FBBC05"
                d="M5.4 14.4c-.2-.7-.4-1.4-.4-2.4s.1-1.7.4-2.4V6.5H1.4C.5 8.3 0 10.1 0 12s.5 3.7 1.4 5.5l4-3.1z"
            />
            <path
                fill="#EA4335"
                d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4C17.9 1.1 15.2 0 12 0 7.4 0 3.4 2.7 1.4 6.5l4 3.1C6.3 6.8 8.9 4.8 12 4.8z"
            />
        </svg>
    );
}
