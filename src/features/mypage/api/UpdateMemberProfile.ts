"use server";

// PATCH /api/v1/users/{userId}. nickname·profileImageKey는 보낸 필드만 바꾸고, 나머지는 유지한다.

import {
    readUserApiErrorMessage,
    requestUserApiResponse,
} from "@/features/auth/api/UserApiClient";
import { checkNicknameAvailability } from "@/features/mypage/api/CheckNickname";
import {
    MEMBER_PROFILE_MISMATCH_MESSAGE,
    getMemberProfile,
} from "@/features/mypage/api/GetMemberProfile";
import { requireUserAuth } from "@/features/mypage/api/RequireUserAuth";
import {
    normalizeNickname,
    toDisplayProfileImageUrl,
    validateNicknameInput,
} from "@/features/mypage/model/MemberProfileEdit";
import { toMemberProfileDto } from "@/features/mypage/model/MemberProfile";

const PROFILE_IMAGE_KEY_MAX_LENGTH = 255;

export type MemberProfileUpdateInput = {
    nickname: string;
    imageUrl?: string;
    currentNickname: string;
    nicknameChecked: boolean;
    expectedMemberId: string;
};

export type MemberProfileUpdateResult =
    | {
          ok: true;
          nickname: string;
          imageUrl?: string;
          email: string;
          memberId: string;
          // data URL은 회원 API 255자 제한으로 못 보낼 수 있다. 상점 프로필 저장이 필요하다.
          remoteImageSaved: boolean;
      }
    | { ok: false; message: string; reason?: "member_mismatch" };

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
        const profileImageKey = toProfileImageKey(input.imageUrl);
        const localImageUrl = input.imageUrl?.trim() || undefined;
        const wantsImage = Boolean(localImageUrl);
        const remoteImageSaved = Boolean(profileImageKey);

        // 255자를 넘는 data URL은 회원 API에 넣을 수 없다. 닉네임만 보내고 사진은 상점 프로필에 둔다.
        if (profileImageKey !== undefined) {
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
            text.trim() === ""
                ? undefined
                : toMemberProfileDto(JSON.parse(text) as unknown);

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

        const apiImageUrl = toDisplayProfileImageUrl(profile.profileImageKey);

        return {
            ok: true,
            nickname: profile.nickname,
            email: profile.email,
            memberId: profile.userId,
            // API에 못 보낸 data URL은 로컬·상점 프로필 표시용으로 유지한다.
            imageUrl: apiImageUrl ?? localImageUrl,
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

    if (!trimmed) {
        return undefined;
    }

    if (trimmed.length > PROFILE_IMAGE_KEY_MAX_LENGTH) {
        return undefined;
    }

    return trimmed;
}
