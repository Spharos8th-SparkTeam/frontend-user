"use client";

import { useId } from "react";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";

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
                <p className="rounded-2xl bg-[#FFF8F2] px-4 py-3 text-xs leading-5 text-[#6B678A]">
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
                <Input
                    id={currentPasswordId}
                    variant="field"
                    type="password"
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
            {codeRemainLabel ? (
                <p className="text-xs text-[#6B678A]">{codeRemainLabel}</p>
            ) : null}

            <FormField id={newPasswordId} label="새 비밀번호" hint={newPasswordHint} required>
                <div className="relative">
                    <Input
                        id={newPasswordId}
                        variant="field"
                        type={newPasswordVisible ? "text" : "password"}
                        value={newPassword}
                        placeholder="새 비밀번호 · 10~20자"
                        required
                        disabled={!actionsEnabled}
                        onChange={onNewPasswordChange}
                        className="pr-16"
                    />
                    <button
                        type="button"
                        className="absolute top-1/2 right-4 -translate-y-1/2 text-xs font-medium text-[#6B678A]"
                        onClick={() => onNewPasswordVisibleChange(!newPasswordVisible)}
                    >
                        {newPasswordVisible ? "숨김" : "표시"}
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
                        disabled={!actionsEnabled}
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

            <Button type="submit" variant="primary" className="w-full" disabled={blocked}>
                {pending ? "변경 중" : actionsEnabled ? "비밀번호 변경" : "연동 대기"}
            </Button>
        </form>
    );
}
