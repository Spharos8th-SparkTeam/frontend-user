"use client";

import { useId } from "react";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";
import { PasswordField } from "@/components/molecules/PasswordField";

type ForgotPasswordFormProps = {
    email: string;
    emailHint?: string;
    code: string;
    codeHint?: string;
    codeRemainLabel?: string;
    codeVerified: boolean;
    password: string;
    passwordHint?: string;
    passwordVisible: boolean;
    confirmPassword: string;
    confirmPasswordHint?: string;
    confirmPasswordVisible: boolean;
    error?: string;
    success?: string;
    pending?: boolean;
    onEmailChange: (value: string) => void;
    onSendCode: () => void;
    onCodeChange: (value: string) => void;
    onConfirmCode: () => void;
    onPasswordChange: (value: string) => void;
    onPasswordVisibleChange: (visible: boolean) => void;
    onConfirmPasswordChange: (value: string) => void;
    onConfirmPasswordVisibleChange: (visible: boolean) => void;
    onSubmit: () => void;
};

export function ForgotPasswordForm({
    email,
    emailHint,
    code,
    codeHint,
    codeRemainLabel,
    codeVerified,
    password,
    passwordHint,
    passwordVisible,
    confirmPassword,
    confirmPasswordHint,
    confirmPasswordVisible,
    error,
    success,
    pending = false,
    onEmailChange,
    onSendCode,
    onCodeChange,
    onConfirmCode,
    onPasswordChange,
    onPasswordVisibleChange,
    onConfirmPasswordChange,
    onConfirmPasswordVisibleChange,
    onSubmit,
}: ForgotPasswordFormProps) {
    const emailId = useId();
    const codeId = useId();
    const passwordId = useId();
    const confirmPasswordId = useId();

    return (
        <form
            className="space-y-5 rounded-lg border border-border bg-card p-5 shadow-sm sm:p-6"
            onSubmit={(event) => {
                event.preventDefault();

                if (pending) {
                    return;
                }

                onSubmit();
            }}
        >
            <FormField id={emailId} label="이메일" hint={emailHint} required>
                <Input
                    id={emailId}
                    variant="field"
                    type="email"
                    value={email}
                    placeholder="example@example.com"
                    required
                    onChange={onEmailChange}
                />
            </FormField>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                    <FormField id={codeId} label="인증번호" hint={codeHint} required>
                        <Input
                            id={codeId}
                            variant="field"
                            type="text"
                            value={code}
                            placeholder="인증번호"
                            required
                            onChange={onCodeChange}
                        />
                    </FormField>
                </div>
                <div className="mb-7 flex gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={pending}
                        onClick={onSendCode}
                    >
                        인증번호 받기
                    </Button>
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={pending || codeVerified}
                        onClick={onConfirmCode}
                    >
                        {codeVerified ? "인증 완료" : "인증 확인"}
                    </Button>
                </div>
            </div>
            {codeRemainLabel ? <p className="text-xs text-[#6f6a63]">{codeRemainLabel}</p> : null}

            <FormField id={passwordId} label="새 비밀번호" hint={passwordHint} required>
                <PasswordField
                    id={passwordId}
                    value={password}
                    placeholder="새 비밀번호 · 10~20자"
                    required
                    visible={passwordVisible}
                    onVisibleChange={onPasswordVisibleChange}
                    onChange={onPasswordChange}
                />
            </FormField>

            <FormField
                id={confirmPasswordId}
                label="비밀번호 확인"
                hint={confirmPasswordHint}
                required
            >
                <PasswordField
                    id={confirmPasswordId}
                    value={confirmPassword}
                    placeholder="새 비밀번호 확인"
                    required
                    visible={confirmPasswordVisible}
                    onVisibleChange={onConfirmPasswordVisibleChange}
                    onChange={onConfirmPasswordChange}
                />
            </FormField>

            {error ? <p className="text-sm text-[#8c4a32]">{error}</p> : null}
            {success ? <p className="text-sm text-[#2F7D4A]">{success}</p> : null}

            <Button type="submit" variant="primary" className="w-full" disabled={pending}>
                {pending ? "변경 중" : "비밀번호 변경"}
            </Button>
        </form>
    );
}
