"use server";

// PATCH /api/v1/users/{userId}. nickname·profileImageKey는 보낸 필드만 바꾸고, 나머지는 유지한다.

import { readUserApiErrorMessage, requestUserApiResponse } from "@/features/auth/api/UserApiClient";
import { checkNicknameAvailability } from "@/features/mypage/api/CheckNickname";
import { getMemberProfile } from "@/features/mypage/api/GetMemberProfile";
import {
    MEMBER_PROFILE_MISMATCH_MESSAGE,
    type MemberProfileUpdateInput,
    type MemberProfileUpdateResult,
} from "@/features/mypage/api/MemberProfileResult";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";
import { readProfileObjectKey } from "@/features/mypage/api/CreateProfileImageReadUrl";
import { resolveMemberProfileImageUrl } from "@/features/mypage/api/ResolveMemberProfileImageUrl";
import { verifyUploadedProfileImage } from "@/features/mypage/api/VerifyUploadedProfileImage";
import {
    normalizeNickname,
    validateNicknameInput,
} from "@/features/mypage/model/MemberProfileEdit";
import { toMemberProfileDto } from "@/features/mypage/model/MemberProfile";

const PROFILE_IMAGE_KEY_MAX_LENGTH = 255;

export async function updateMemberProfile(
    input: MemberProfileUpdateInput,
): Promise<MemberProfileUpdateResult> {
    const validationError = validateNicknameInput(input.nickname);

    if (validationError) {
        return { ok: false, message: validationError };
    }

    const nickname = normalizeNickname(input.nickname);
    const currentNickname = normalizeNickname(input.currentNickname);
    const nicknameChanged = nickname !== currentNickname;

    if (nicknameChanged && !input.nicknameChecked) {
        return { ok: false, message: "닉네임 중복 확인을 먼저 해 주세요." };
    }

    if (nicknameChanged) {
        const check = checkNicknameAvailability(nickname, currentNickname);

        if (!check.ok) {
            return check;
        }
    }

    try {
        const { authorization, memberId } = await requireUserAuth();
        const expected = input.expectedMemberId.trim();

        if (expected === "" || expected !== memberId) {
            return {
                ok: false,
                reason: "member_mismatch",
                message: MEMBER_PROFILE_MISMATCH_MESSAGE,
            };
        }

        const body: {
            nickname: string;
            profileImageKey?: string;
        } = {
            nickname,
        };
        const localImageUrl = input.imageTouched ? input.imageUrl?.trim() || undefined : undefined;
        const wantsImage = input.imageTouched && Boolean(localImageUrl);
        const profileImageKey = input.imageTouched ? toProfileImageKey(localImageUrl) : undefined;
        const remoteImageSaved = Boolean(profileImageKey);

        // 사진을 바꾼 요청만 profileImageKey를 보낸다. 소유자는 uploadGrant로 확인한다.
        if (input.imageTouched && wantsImage && !profileImageKey) {
            return { ok: false, message: "프로필 사진 키가 올바르지 않아요. 다시 첨부해 주세요." };
        }

        if (input.imageTouched && profileImageKey !== undefined) {
            const verified = await verifyUploadedProfileImage({
                memberId,
                objectKey: profileImageKey,
                uploadGrant: input.uploadGrant,
            });

            if (!verified.ok) {
                return { ok: false, message: verified.message };
            }

            body.profileImageKey = verified.objectKey;
        }

        const response = await requestUserApiResponse(`/api/v1/users/${memberId}`, {
            method: "PATCH",
            headers: {
                Authorization: authorization,
            },
            body: JSON.stringify(body),
        });

        if (!response.ok) {
            const detail = await readUserApiErrorMessage(response);

            return {
                ok: false,
                message: detail ?? `회원 서비스 응답 ${response.status}. /api/v1/users/{userId}`,
            };
        }

        const text = await response.text();
        let profile =
            text.trim() === "" ? undefined : toMemberProfileDto(JSON.parse(text) as unknown);

        // 204·빈 본문이면 저장은 됐을 수 있어 최신 조회로 결과를 맞춘다.
        if (!profile) {
            const refreshed = await getMemberProfile(expected);

            if (refreshed.ok) {
                profile = refreshed.profile;
            }
        }

        if (!profile) {
            const imageUrl = profileImageKey
                ? await resolveMemberProfileImageUrl(profileImageKey)
                : undefined;

            return {
                ok: true,
                nickname,
                email: "",
                memberId: expected,
                imageUrl,
                remoteImageSaved: remoteImageSaved && wantsImage,
            };
        }

        if (profile.userId !== expected) {
            return {
                ok: false,
                reason: "member_mismatch",
                message: MEMBER_PROFILE_MISMATCH_MESSAGE,
            };
        }

        const apiImageUrl = await resolveMemberProfileImageUrl(profile.profileImageKey);
        const savedImageUrl =
            apiImageUrl ??
            (profileImageKey ? await resolveMemberProfileImageUrl(profileImageKey) : undefined);
        // 화면에는 object key가 아니라 표시 URL만 넘긴다.
        const imageUrl =
            input.imageTouched && !wantsImage ? undefined : savedImageUrl;

        return {
            ok: true,
            nickname: profile.nickname,
            email: profile.email,
            memberId: profile.userId,
            imageUrl,
            remoteImageSaved: remoteImageSaved && wantsImage,
        };
    } catch (error) {
        return {
            ok: false,
            message: error instanceof Error ? error.message : "회원 정보를 저장하지 못했어요.",
        };
    }
}

function toProfileImageKey(imageUrl: string | undefined): string | undefined {
    const trimmed = imageUrl?.trim();

    if (!trimmed || trimmed.startsWith("data:image/")) {
        return undefined;
    }

    // 회원 API에는 profile/ object key만 보낸다. 서명 URL은 저장하지 않는다.
    const objectKey = readProfileObjectKey(trimmed);

    if (!objectKey || objectKey.length > PROFILE_IMAGE_KEY_MAX_LENGTH) {
        return undefined;
    }

    return objectKey;
}
