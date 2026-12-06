"use client";

import { useId } from "react";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";

type WithdrawFormProps = {
    email: string;
    code: string;
    codeHint?: string;
    codeRemainLabel?: string;
    codeVerified: boolean;
    password: string;
    error?: string;
    pending?: boolean;
    actionsEnabled?: boolean;
    mockNotice?: string;
    onSendCode: () => void;
    onCodeChange: (value: string) => void;
    onConfirmCode: () => void;
    onPasswordChange: (value: string) => void;
    onSubmit: () => void;
};

export function WithdrawForm({
    email,
    code,
    codeHint,
    codeRemainLabel,
    codeVerified,
    password,
    error,
    pending = false,
    actionsEnabled = true,
    mockNotice,
    onSendCode,
    onCodeChange,
    onConfirmCode,
    onPasswordChange,
    onSubmit,
}: WithdrawFormProps) {
    const emailId = useId();
    const codeId = useId();
    const passwordId = useId();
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
                <div className="flex gap-2 mb-7">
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

            <FormField id={passwordId} label="현재 비밀번호" required>
                <Input
                    id={passwordId}
                    variant="field"
                    type="password"
                    value={password}
                    placeholder="현재 비밀번호"
                    required
                    disabled={!actionsEnabled}
                    onChange={onPasswordChange}
                />
            </FormField>

            <p className="rounded-2xl bg-[#FFF8F2] px-4 py-3 text-xs leading-5 text-[#6B678A]">
                거래 기록이 있으면 이메일, 계좌, 주소는 암호화해 5년 보관합니다. 그 외 정보는 바로
                삭제됩니다.
            </p>

            {error ? <p className="text-sm text-[#8454E8]">{error}</p> : null}

            <Button type="submit" variant="primary" className="w-full" disabled={blocked}>
                {pending ? "탈퇴 처리 중" : actionsEnabled ? "탈퇴" : "연동 대기"}
            </Button>
        </form>
    );
}
