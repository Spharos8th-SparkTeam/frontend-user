"use client";

import { useId } from "react";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";
import { PasswordField } from "@/components/molecules/PasswordField";

type PasswordChangeFormProps = {
    email: string;
    currentPassword: string;
    code: string;
    codeHint?: string;
    codeRemainLabel?: string;
    codeVerified: boolean;
    newPassword: string;
    newPasswordHint?: string;
    newPasswordVisible: boolean;
    confirmPassword: string;
    confirmPasswordHint?: string;
    confirmPasswordVisible: boolean;
    error?: string;
    success?: string;
    pending?: boolean;
    actionsEnabled?: boolean;
    mockNotice?: string;
    onCurrentPasswordChange: (value: string) => void;
    onSendCode: () => void;
    onCodeChange: (value: string) => void;
    onConfirmCode: () => void;
    onNewPasswordChange: (value: string) => void;
    onNewPasswordVisibleChange: (visible: boolean) => void;
    onConfirmPasswordChange: (value: string) => void;
    onConfirmPasswordVisibleChange: (visible: boolean) => void;
    onSubmit: () => void;
};

export function PasswordChangeForm({
    email,
    currentPassword,
    code,
    codeHint,
    codeRemainLabel,
    codeVerified,
    newPassword,
    newPasswordHint,
    newPasswordVisible,
    confirmPassword,
    confirmPasswordHint,
    confirmPasswordVisible,
    error,
    success,
    pending = false,
    actionsEnabled = true,
    mockNotice,
    onCurrentPasswordChange,
    onSendCode,
    onCodeChange,
    onConfirmCode,
    onNewPasswordChange,
    onNewPasswordVisibleChange,
    onConfirmPasswordChange,
    onConfirmPasswordVisibleChange,
    onSubmit,
}: PasswordChangeFormProps) {
    const emailId = useId();
    const currentPasswordId = useId();
    const codeId = useId();
    const newPasswordId = useId();
    const confirmPasswordId = useId();
    const blocked = pending || !actionsEnabled;

    return (
        <form
            className="space-y-5 clay-panel rounded-clay p-5 sm:p-6"
            onSubmit={(event) => {
                event.preventDefault();

                if (blocked) {
                    return;
                }

                onSubmit();
            }}
        >
            {mockNotice ? (
                <p className="rounded-2xl bg-[#f4f1eb] px-4 py-3 text-xs leading-5 text-[#6f6a63]">
                    {mockNotice}
                </p>
            ) : null}

            <FormField id={emailId} label="이메일">
                <Input
                    id={emailId}
                    variant="field"
                    type="email"
                    value={email}
                    readOnly
                    onChange={() => undefined}
                />
            </FormField>

            <FormField id={currentPasswordId} label="현재 비밀번호" required>
                <PasswordField
                    id={currentPasswordId}
                    value={currentPassword}
                    placeholder="현재 비밀번호"
                    required
                    disabled={!actionsEnabled}
                    onChange={onCurrentPasswordChange}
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
                            placeholder="6자리 인증번호"
                            required
                            disabled={!actionsEnabled}
                            onChange={onCodeChange}
                        />
                    </FormField>
                </div>
                <div className="flex mb-7 gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={blocked || email.trim() === ""}
                        onClick={onSendCode}
                    >
                        인증번호 발송
                    </Button>
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={blocked || codeVerified}
                        onClick={onConfirmCode}
                    >
                        {codeVerified ? "인증 완료" : "인증 확인"}
                    </Button>
                </div>
            </div>
            {codeRemainLabel ? <p className="text-xs text-[#6f6a63]">{codeRemainLabel}</p> : null}

            <FormField id={newPasswordId} label="새 비밀번호" hint={newPasswordHint} required>
                <PasswordField
                    id={newPasswordId}
                    value={newPassword}
                    placeholder="새 비밀번호 · 10~20자"
                    required
                    disabled={!actionsEnabled}
                    visible={newPasswordVisible}
                    onVisibleChange={onNewPasswordVisibleChange}
                    onChange={onNewPasswordChange}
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
                    disabled={!actionsEnabled}
                    visible={confirmPasswordVisible}
                    onVisibleChange={onConfirmPasswordVisibleChange}
                    onChange={onConfirmPasswordChange}
                />
            </FormField>

            {error ? <p className="text-sm text-[#8c4a32]">{error}</p> : null}
            {success ? <p className="text-sm text-[#2F7D4A]">{success}</p> : null}

            <Button type="submit" variant="primary" className="w-full" disabled={blocked}>
                {pending ? "변경 중" : "비밀번호 변경"}
            </Button>
        </form>
    );
}
