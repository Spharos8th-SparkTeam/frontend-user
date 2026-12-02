import { checkNicknameAvailability } from "@/features/mypage/api/CheckNickname";
import {
    normalizeNickname,
    validateNicknameInput,
} from "@/features/mypage/model/MemberProfileEdit";

export type MemberProfileUpdateInput = {
    nickname: string;
    imageUrl?: string;
    currentNickname: string;
    nicknameChecked: boolean;
};

export type MemberProfileUpdateResult =
    | { ok: true; nickname: string; imageUrl?: string }
    | { ok: false; message: string };

// PATCH /api/v1/users/{userId} 연동 전 로컬 검증·저장용 mock이다.
export function updateMemberProfile(
    input: MemberProfileUpdateInput,
): MemberProfileUpdateResult {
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

    return {
        ok: true,
        nickname,
        imageUrl: input.imageUrl?.trim() || undefined,
    };
}
