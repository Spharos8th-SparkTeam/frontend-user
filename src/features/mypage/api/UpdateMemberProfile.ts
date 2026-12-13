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
import {
    normalizeNickname,
    validateNicknameInput,
} from "@/features/mypage/model/MemberProfileEdit";
import { toMemberProfileDto } from "@/features/mypage/model/MemberProfile";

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
        const wantsImage = input.imageTouched && Boolean(localImageUrl || input.profileImageKey);
        const profileImageKey = input.imageTouched
            ? readProfileObjectKey(input.profileImageKey)
            : undefined;
        const remoteImageSaved = Boolean(profileImageKey);

        // 사진을 바꾼 요청만 S3 object key를 보낸다. data URL은 255자 제한 때문에 PATCH에 넣지 않는다.
        if (input.imageTouched && wantsImage && !profileImageKey) {
            return { ok: false, message: "프로필 사진 키가 올바르지 않아요. 다시 첨부해 주세요." };
        }

        if (input.imageTouched && profileImageKey !== undefined) {
            body.profileImageKey = profileImageKey;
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
            return {
                ok: true,
                nickname,
                email: "",
                memberId: expected,
                imageUrl: localImageUrl,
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
        // 새 사진을 API에 못 보냈으면 응답의 기존 URL보다 사용자가 고른 값을 쓴다.
        const imageUrl =
            input.imageTouched && wantsImage && !remoteImageSaved
                ? localImageUrl
                : input.imageTouched && !wantsImage
                  ? undefined
                  : (apiImageUrl ?? localImageUrl);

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
