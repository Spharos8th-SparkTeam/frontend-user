"use client";

import { useId, useRef } from "react";
import { Avatar } from "@/components/atoms/Avatar";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { FormField } from "@/components/molecules/FormField";
import { NICKNAME_MAX_LENGTH } from "@/features/mypage/model/MemberProfileEdit";

type ProfileEditFormProps = {
    email: string;
    nickname: string;
    imageUrl?: string;
    avatarInitial: string;
    nicknameStatus?: { ok: boolean; message: string };
    error?: string;
    success?: string;
    pending?: boolean;
    photoReading?: boolean;
    onNicknameChange: (value: string) => void;
    onSelectPhoto: (file: File) => void;
    onCheckNickname: () => void;
    onSubmit: () => void;
};

export function ProfileEditForm({
    email,
    nickname,
    imageUrl,
    avatarInitial,
    nicknameStatus,
    error,
    success,
    pending = false,
    photoReading = false,
    onNicknameChange,
    onSelectPhoto,
    onCheckNickname,
    onSubmit,
}: ProfileEditFormProps) {
    const nicknameId = useId();
    const emailId = useId();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const submitDisabled = pending || photoReading;

    return (
        <form
            className="space-y-6 rounded-[28px] bg-white p-5 shadow-[0_10px_30px_rgba(90,60,30,0.04)] sm:p-6"
            onSubmit={(event) => {
                event.preventDefault();

                if (submitDisabled) {
                    return;
                }

                onSubmit();
            }}
        >
            <div className="flex flex-col items-center gap-4">
                <Avatar initial={avatarInitial} size="lg" imageUrl={imageUrl} />
                <button
                    type="button"
                    disabled={pending || photoReading}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#E7DFD6] bg-[#FFF9F4] px-4 py-4 text-sm font-medium text-[#49382F] hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                    <Icon name="camera" className="h-5 w-5 text-[#6F675F]" />
                    {photoReading ? "사진 준비 중" : "사진 첨부하기"}
                </button>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg"
                    className="sr-only"
                    onChange={(event) => {
                        const file = event.target.files?.[0];

                        if (file) {
                            onSelectPhoto(file);
                        }

                        event.target.value = "";
                    }}
                />
                <p className="text-xs text-[#8A8178]">
                    png, jpg · 최대 2MB · 저장 전 자동으로 축소돼요.
                </p>
            </div>

            <FormField id={emailId} label="이메일">
                <Input
                    id={emailId}
                    variant="field"
                    type="email"
                    value={email}
                    readOnly
                    onChange={() => undefined}
                />
                <p className="mt-2 text-xs text-[#8A8178]">이메일은 변경할 수 없어요.</p>
            </FormField>

            <FormField id={nicknameId} label="닉네임" required>
                <div className="flex gap-2">
                    <Input
                        id={nicknameId}
                        variant="field"
                        value={nickname}
                        placeholder="닉네임을 입력해 주세요"
                        onChange={onNicknameChange}
                        className="flex-1"
                    />
                    <Button
                        type="button"
                        variant="secondary"
                        className="shrink-0"
                        disabled={submitDisabled}
                        onClick={onCheckNickname}
                    >
                        중복 확인
                    </Button>
                </div>
                <p className="mt-2 text-xs text-[#8A8178]">
                    최대 {NICKNAME_MAX_LENGTH}자까지 입력할 수 있어요.
                </p>
                {nicknameStatus ? (
                    <p
                        className={`mt-2 text-sm ${
                            nicknameStatus.ok ? "text-[#2F7D4A]" : "text-[#BA5847]"
                        }`}
                    >
                        {nicknameStatus.message}
                    </p>
                ) : null}
            </FormField>

            {error ? <p className="text-sm text-[#BA5847]">{error}</p> : null}
            {success ? <p className="text-sm text-[#2F7D4A]">{success}</p> : null}

            <div className="flex gap-2">
                <Button href="/mypage" variant="secondary" className="flex-1">
                    취소
                </Button>
                <Button
                    type="submit"
                    variant="primary"
                    className="flex-1"
                    disabled={submitDisabled}
                >
                    {pending ? "저장 중" : photoReading ? "사진 준비 중" : "저장하기"}
                </Button>
            </div>
        </form>
    );
}
