"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ProfileEditForm } from "@/components/organisms/ProfileEditForm";
import { ProfileEditTemplate } from "@/components/templates/ProfileEditTemplate";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { checkNicknameAvailability } from "@/features/mypage/api/CheckNickname";
import { getMemberProfile } from "@/features/mypage/api/GetMemberProfile";
import { MEMBER_PROFILE_MISMATCH_MESSAGE } from "@/features/mypage/api/MemberProfileResult";
import { updateMemberProfile } from "@/features/mypage/api/UpdateMemberProfile";
import { uploadProfileImageFile } from "@/features/mypage/api/UploadProfileImageFile";
import { normalizeNickname } from "@/features/mypage/model/MemberProfileEdit";
import { publishMemberOwnProfile } from "@/features/mypage/model/MemberOwnProfile";
import { createCompressedProfileImageAsset } from "@/features/mypage/model/ProfileImage";
import {
    saveSellerPublicProfile,
    useSellerPublicProfile,
} from "@/features/product/model/SellerPublicProfile";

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
    const sellerProfile = useSellerPublicProfile(member?.memberId);
    const [email, setEmail] = useState(member?.email ?? "");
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
    const [loadingProfile, setLoadingProfile] = useState(Boolean(member));
    const photoReadIdRef = useRef(0);
    const imageTouchedRef = useRef(false);
    const pendingImageBlobRef = useRef<Blob | undefined>();
    const currentNicknameRef = useRef(member?.name ?? "");
    const memberIdRef = useRef(member?.memberId?.trim() || undefined);
    const loadRequestIdRef = useRef(0);

    memberIdRef.current = member?.memberId?.trim() || undefined;

    useEffect(() => {
        // 이전 회원의 사진 초안·진행 중 읽기는 새 회원 조회 전에 버린다.
        photoReadIdRef.current += 1;
        imageTouchedRef.current = false;
        pendingImageBlobRef.current = undefined;
        setPhotoReading(false);
        setImageUrl(undefined);
        setCheckedNickname(undefined);
        setNicknameStatus(undefined);
        setSuccess("");
        setError("");

        if (!member) {
            setLoadingProfile(false);
            return;
        }

        const expectedMemberId = member.memberId?.trim();

        if (!expectedMemberId) {
            setLoadingProfile(false);
            setError("로그인 회원 정보가 없어 프로필을 불러올 수 없어요. 다시 로그인해 주세요.");
            return;
        }

        const requestId = ++loadRequestIdRef.current;
        let cancelled = false;

        setLoadingProfile(true);
        setEmail(member.email);
        setNickname(member.name);
        currentNicknameRef.current = member.name;

        void getMemberProfile(expectedMemberId)
            .then((result) => {
                if (cancelled || requestId !== loadRequestIdRef.current) {
                    return;
                }

                // 응답 전에 화면 회원이 바뀌었으면 이 결과를 버린다.
                if (memberIdRef.current !== expectedMemberId) {
                    return;
                }

                if (!result.ok) {
                    setError(result.message);
                    setLoadingProfile(false);
                    return;
                }

                const { profile } = result;
                const serverImage = result.imageUrl;

                setEmail(profile.email);
                setNickname(profile.nickname);
                currentNicknameRef.current = profile.nickname;
                setCheckedNickname(undefined);
                setNicknameStatus(undefined);

                // 조회 성공만으로 localStorage 세션을 덮어쓰지 않는다. 폼 값만 맞춘다.
                setImageUrl(
                    isPersistableImageUrl(serverImage)
                        ? serverImage
                        : isPersistableImageUrl(sellerProfile?.imageUrl)
                          ? sellerProfile?.imageUrl
                          : isPersistableImageUrl(member.imageUrl)
                            ? member.imageUrl
                            : undefined,
                );
                publishMemberOwnProfile(expectedMemberId, {
                    nickname: profile.nickname,
                    email: profile.email,
                    imageUrl: isPersistableImageUrl(serverImage) ? serverImage : undefined,
                });

                setLoadingProfile(false);
            })
            .catch((loadError: unknown) => {
                if (cancelled || requestId !== loadRequestIdRef.current) {
                    return;
                }

                if (memberIdRef.current !== expectedMemberId) {
                    return;
                }

                setError(
                    loadError instanceof Error
                        ? loadError.message
                        : "회원 정보를 불러오지 못했어요.",
                );
                setLoadingProfile(false);
            });

        return () => {
            cancelled = true;
        };
        // 로그인 회원 UUID가 바뀔 때만 서버 프로필을 다시 읽는다.
        // eslint-disable-next-line react-hooks/exhaustive-deps -- member 객체 전체가 아니라 memberId만 본다
    }, [member?.memberId]);

    useEffect(() => {
        if (imageTouchedRef.current || loadingProfile) {
            return;
        }

        if (!isPersistableImageUrl(imageUrl) && isPersistableImageUrl(sellerProfile?.imageUrl)) {
            setImageUrl(sellerProfile?.imageUrl);
        }
    }, [sellerProfile?.imageUrl, imageUrl, loadingProfile]);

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
            const asset = await createCompressedProfileImageAsset(file);

            // 더 늦게 선택한 파일의 읽기만 반영한다.
            if (readId !== photoReadIdRef.current) {
                return;
            }

            imageTouchedRef.current = true;
            pendingImageBlobRef.current = asset.blob;
            setImageUrl(asset.dataUrl);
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
        const result = checkNicknameAvailability(nickname, currentNicknameRef.current);

        setNicknameStatus(result);
        setCheckedNickname(result.ok ? normalizeNickname(nickname) : undefined);
        setError("");
        setSuccess("");
    }

    async function submit() {
        if (pending || photoReading || loadingProfile) {
            return;
        }

        const expectedMemberId = currentMember.memberId?.trim();

        if (!expectedMemberId) {
            setError("로그인 회원 정보가 없어 프로필을 저장할 수 없어요. 다시 로그인해 주세요.");
            return;
        }

        setPending(true);
        setError("");
        setSuccess("");

        try {
            const nicknameChanged =
                normalizeNickname(nickname) !== normalizeNickname(currentNicknameRef.current);
            const imageTouched = imageTouchedRef.current;
            const selectedImageUrl = isPersistableImageUrl(imageUrl) ? imageUrl : undefined;
            let profileImageValue = imageTouched ? selectedImageUrl : undefined;
            let uploadedPublicUrl: string | undefined;

            // 새로 고른 사진은 S3 profile/ 에 올린 뒤 object key만 회원 API에 보낸다.
            if (imageTouched && pendingImageBlobRef.current) {
                const uploaded = await uploadProfileImageFile(pendingImageBlobRef.current);

                if (memberIdRef.current !== expectedMemberId) {
                    setError(MEMBER_PROFILE_MISMATCH_MESSAGE);
                    return;
                }

                if (!uploaded.ok) {
                    setError(uploaded.message);
                    return;
                }

                profileImageValue = uploaded.objectKey;
                uploadedPublicUrl = uploaded.publicUrl;
            }

            const result = await updateMemberProfile({
                nickname,
                imageTouched,
                // 사진을 바꾼 요청에만 key/URL을 넘겨 다른 탭의 최신 사진을 덮지 않는다.
                imageUrl: imageTouched ? profileImageValue : undefined,
                currentNickname: currentNicknameRef.current,
                nicknameChecked:
                    !nicknameChanged || checkedNickname === normalizeNickname(nickname),
                expectedMemberId,
            });

            if (memberIdRef.current !== expectedMemberId) {
                setError(MEMBER_PROFILE_MISMATCH_MESSAGE);
                return;
            }

            if (!result.ok) {
                setError(result.message);
                return;
            }

            // 헤더·마이페이지는 Presigned 표시 URL(result.imageUrl)을 쓴다.
            const displayImageUrl = imageTouched
                ? result.imageUrl || uploadedPublicUrl || selectedImageUrl
                : result.imageUrl || selectedImageUrl;
            // 상점 로컬 폴백에는 만료 없는 공개 경로를 우선 둔다.
            const sellerImageUrl = imageTouched
                ? uploadedPublicUrl || result.imageUrl || selectedImageUrl
                : undefined;

            currentNicknameRef.current = result.nickname;
            loginWithProfile({
                email: result.email || currentMember.email,
                name: result.nickname,
                memberId: expectedMemberId,
                imageUrl: displayImageUrl,
            });
            publishMemberOwnProfile(expectedMemberId, {
                nickname: result.nickname,
                email: result.email || currentMember.email,
                imageUrl: isPersistableImageUrl(displayImageUrl) ? displayImageUrl : undefined,
            });

            try {
                await saveSellerPublicProfile({
                    expectedMemberId,
                    name: result.nickname,
                    imageUrl: sellerImageUrl,
                    imageMode: imageTouched ? (sellerImageUrl ? "set" : "clear") : "omit",
                });
            } catch (sellerError) {
                if (memberIdRef.current !== expectedMemberId) {
                    setError(MEMBER_PROFILE_MISMATCH_MESSAGE);
                    return;
                }

                // 회원 PATCH는 이미 성공했다. 사진 초안은 남겨 상점 저장을 다시 시도할 수 있게 한다.
                const sellerDetail =
                    sellerError instanceof Error
                        ? sellerError.message
                        : "상점 프로필을 저장하지 못했어요.";

                setSuccess("회원 정보를 저장했어요.");
                setError(`상점 프로필 반영에 실패했어요. ${sellerDetail}`);
                return;
            }

            if (memberIdRef.current !== expectedMemberId) {
                setError(MEMBER_PROFILE_MISMATCH_MESSAGE);
                return;
            }

            imageTouchedRef.current = false;
            pendingImageBlobRef.current = undefined;
            setSuccess("회원 정보를 저장했어요.");
            router.push("/mypage");
            router.refresh();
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
                email={email || currentMember.email}
                nickname={nickname}
                imageUrl={imageUrl}
                avatarInitial={nickname || currentMember.name}
                nicknameStatus={nicknameStatus}
                error={error}
                success={success}
                pending={pending || loadingProfile}
                photoReading={photoReading}
                onNicknameChange={changeNickname}
                onSelectPhoto={(file) => {
                    void selectPhoto(file);
                }}
                onCheckNickname={checkNickname}
                onSubmit={() => {
                    void submit();
                }}
            />
        </ProfileEditTemplate>
    );
}
