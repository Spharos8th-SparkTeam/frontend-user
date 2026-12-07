"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";
import { InlineLink } from "@/components/molecules/InlineLink";
import { SocialAuthGroup, type SocialProvider } from "@/components/molecules/SocialAuthGroup";
import { SignUpIntro } from "@/components/organisms/SignUpIntro";
import { beginGoogleLogin } from "@/features/auth/api/GoogleAuthActions";
import { readNextPath } from "@/features/auth/model/MemberPath";
import { useMemberSession } from "@/features/auth/model/MemberSession";

export function LoginPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { login, loginWithSocial } = useMemberSession();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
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

    async function submit() {
        if (!email.trim() || !password) {
            setError("이메일과 비밀번호를 입력해 주세요.");
            return;
        }

        if (pending) {
            return;
        }

        setPending(true);
        setError("");

        try {
            const result = await login(email.trim(), password);

            if (!result.ok) {
                setError(result.message);
                return;
            }

            router.push(readNextPath(searchParams.get("next")));
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "로그인에 실패했습니다. 다시 시도해 주세요.",
            );
        } finally {
            setPending(false);
        }
    }

    async function submitSocial(provider: SocialProvider) {
        if (pending) {
            return;
        }

        setPending(true);
        setError("");

        try {
            if (provider === "google") {
                const googleResult = await beginGoogleLogin(searchParams.get("next") ?? undefined);

                if (googleResult.mode === "error") {
                    setError(googleResult.message);
                    return;
                }

                // OAuth 미설정 로컬에서만 데모 세션으로 이어진다.
                const demoResult = await loginWithSocial("google");

                if (!demoResult.ok) {
                    setError(demoResult.message);
                    return;
                }

                router.push(readNextPath(searchParams.get("next")));
                return;
            }

            const result = await loginWithSocial(provider);

            if (!result.ok) {
                setError(result.message);
                return;
            }

            router.push(readNextPath(searchParams.get("next")));
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "소셜 로그인에 실패했습니다. 다시 시도해 주세요.",
            );
        } finally {
            setPending(false);
        }
    }

    return (
        <div className="mx-auto flex w-full max-w-xl flex-col gap-8 pt-8">
            <SignUpIntro
                title="다시 만나서 반가워요"
                description="이메일로 들어오거나, 아래 소셜 계정을 사용할 수 있어요."
            />
            <form
                className="space-y-6 clay-panel rounded-clay p-5 sm:p-6"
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
                    />
                </FormField>
                <FormField id="login-password" label="비밀번호" required>
                    <Input
                        id="login-password"
                        variant="field"
                        type="password"
                        value={password}
                        placeholder="비밀번호"
                        onChange={setPassword}
                    />
                </FormField>
                <p className="text-right text-sm text-[#6B678A]">
                    <InlineLink href="/forgot">비밀번호 찾기</InlineLink>
                </p>
                {error ? <p className="text-sm text-[#8454E8]">{error}</p> : null}
                <Button variant="accent" type="submit" className="w-full" disabled={pending}>
                    {pending ? "로그인 중" : "이메일로 로그인"}
                </Button>
                <p className="text-center text-sm text-[#6B678A]">
                    계정이 없으신가요? <InlineLink href="/signup">회원가입</InlineLink>
                </p>
                <div className="border-t border-clay-line pt-6">
                    <SocialAuthGroup
                        title="또는 소셜 계정으로 계속하기"
                        options={[
                            { id: "line", label: "LINE으로 계속하기" },
                            { id: "google", label: "Google로 계속하기" },
                            { id: "x", label: "X로 계속하기" },
                            { id: "apple", label: "Apple로 계속하기" },
                        ]}
                        onSelect={(provider) => {
                            void submitSocial(provider);
                        }}
                    />
                </div>
            </form>
        </div>
    );
}
