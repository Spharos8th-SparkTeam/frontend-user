"use client";

import { useId } from "react";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";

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
            className="space-y-5 clay-panel rounded-clay p-5 sm:p-6"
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
                <div className="mb-11 flex gap-2">
                    <Button type="button" variant="secondary" disabled={pending} onClick={onSendCode}>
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
            {codeRemainLabel ? (
                <p className="text-xs text-[#6B678A]">{codeRemainLabel}</p>
            ) : null}

            <FormField id={passwordId} label="새 비밀번호" hint={passwordHint} required>
                <div className="relative">
                    <Input
                        id={passwordId}
                        variant="field"
                        type={passwordVisible ? "text" : "password"}
                        value={password}
                        placeholder="새 비밀번호 · 10~20자"
                        required
                        onChange={onPasswordChange}
                        className="pr-16"
                    />
                    <button
                        type="button"
                        className="absolute top-1/2 right-4 -translate-y-1/2 text-xs font-medium text-[#6B678A]"
                        onClick={() => onPasswordVisibleChange(!passwordVisible)}
                    >
                        {passwordVisible ? "숨김" : "표시"}
                    </button>
                </div>
            </FormField>

            <FormField
                id={confirmPasswordId}
                label="비밀번호 확인"
                hint={confirmPasswordHint}
                required
            >
                <div className="relative">
                    <Input
                        id={confirmPasswordId}
                        variant="field"
                        type={confirmPasswordVisible ? "text" : "password"}
                        value={confirmPassword}
                        placeholder="새 비밀번호 확인"
                        required
                        onChange={onConfirmPasswordChange}
                        className="pr-16"
                    />
                    <button
                        type="button"
                        className="absolute top-1/2 right-4 -translate-y-1/2 text-xs font-medium text-[#6B678A]"
                        onClick={() => onConfirmPasswordVisibleChange(!confirmPasswordVisible)}
                    >
                        {confirmPasswordVisible ? "숨김" : "표시"}
                    </button>
                </div>
            </FormField>

            {error ? <p className="text-sm text-[#8454E8]">{error}</p> : null}
            {success ? <p className="text-sm text-[#2F7D4A]">{success}</p> : null}

            <Button type="submit" variant="primary" className="w-full" disabled={pending}>
                {pending ? "변경 중" : "비밀번호 변경"}
            </Button>
        </form>
    );
}
