"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ProfileEditForm } from "@/components/organisms/ProfileEditForm";
import { ProfileEditTemplate } from "@/components/templates/ProfileEditTemplate";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { checkNicknameAvailability } from "@/features/mypage/api/CheckNickname";
import { updateMemberProfile } from "@/features/mypage/api/UpdateMemberProfile";
import { normalizeNickname } from "@/features/mypage/model/MemberProfileEdit";
import { createCompressedProfileImage } from "@/features/mypage/model/ProfileImage";

function isPersistableImageUrl(value: string | undefined): value is string {
    return Boolean(
        value &&
            (value.startsWith("data:image/") ||
                value.startsWith("http://") ||
                value.startsWith("https://")),
    );
}

export function ProfileEditPage() {
    const router = useRouter();
    const { member, loginWithProfile } = useMemberSession();
    const [nickname, setNickname] = useState(member?.name ?? "");
    const [imageUrl, setImageUrl] = useState(
        isPersistableImageUrl(member?.imageUrl) ? member?.imageUrl : undefined,
    );
    const [checkedNickname, setCheckedNickname] = useState<string | undefined>();
    const [nicknameStatus, setNicknameStatus] = useState<{ ok: boolean; message: string }>();
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [pending, setPending] = useState(false);
    const [photoReading, setPhotoReading] = useState(false);
    const photoReadIdRef = useRef(0);

    useEffect(() => {
        if (!member) {
            return;
        }

        setNickname(member.name);
        setImageUrl(isPersistableImageUrl(member.imageUrl) ? member.imageUrl : undefined);
        setCheckedNickname(undefined);
        setNicknameStatus(undefined);
    }, [member]);

    if (!member) {
        return null;
    }

    const currentMember = member;

    function changeNickname(value: string) {
        setNickname(value);
        setCheckedNickname(undefined);
        setNicknameStatus(undefined);
        setError("");
        setSuccess("");
    }

    async function selectPhoto(file: File) {
        const readId = photoReadIdRef.current + 1;

        photoReadIdRef.current = readId;
        setPhotoReading(true);
        setError("");
        setSuccess("");

        try {
            const dataUrl = await createCompressedProfileImage(file);

            // 더 늦게 선택한 파일의 읽기만 반영한다.
            if (readId !== photoReadIdRef.current) {
                return;
            }

            setImageUrl(dataUrl);
        } catch (readError) {
            if (readId !== photoReadIdRef.current) {
                return;
            }

            setError(
                readError instanceof Error ? readError.message : "사진을 읽지 못했습니다.",
            );
        } finally {
            if (readId === photoReadIdRef.current) {
                setPhotoReading(false);
            }
        }
    }

    function checkNickname() {
        const result = checkNicknameAvailability(nickname, currentMember.name);

        setNicknameStatus(result);
        setCheckedNickname(result.ok ? normalizeNickname(nickname) : undefined);
        setError("");
        setSuccess("");
    }

    function submit() {
        if (pending || photoReading) {
            return;
        }

        setPending(true);
        setError("");
        setSuccess("");

        try {
            const nicknameChanged =
                normalizeNickname(nickname) !== normalizeNickname(currentMember.name);
            const result = updateMemberProfile({
                nickname,
                imageUrl: isPersistableImageUrl(imageUrl) ? imageUrl : undefined,
                currentNickname: currentMember.name,
                nicknameChecked:
                    !nicknameChanged || checkedNickname === normalizeNickname(nickname),
            });

            if (!result.ok) {
                setError(result.message);
                return;
            }

            loginWithProfile({
                email: currentMember.email,
                name: result.nickname,
                memberId: currentMember.memberId,
                imageUrl: result.imageUrl,
            });
            setSuccess("회원 정보를 저장했어요.");
            router.push("/mypage");
        } catch (saveError) {
            setError(
                saveError instanceof Error
                    ? saveError.message
                    : "회원 정보를 저장하지 못했어요. 다시 시도해 주세요.",
            );
        } finally {
            setPending(false);
        }
    }

    return (
        <ProfileEditTemplate description="프로필 사진과 닉네임을 수정할 수 있어요. 이메일은 바꿀 수 없습니다.">
            <ProfileEditForm
                email={currentMember.email}
                nickname={nickname}
                imageUrl={imageUrl}
                avatarInitial={nickname || currentMember.name}
                nicknameStatus={nicknameStatus}
                error={error}
                success={success}
                pending={pending}
                photoReading={photoReading}
                onNicknameChange={changeNickname}
                onSelectPhoto={(file) => {
                    void selectPhoto(file);
                }}
                onCheckNickname={checkNickname}
                onSubmit={submit}
            />
        </ProfileEditTemplate>
    );
}
