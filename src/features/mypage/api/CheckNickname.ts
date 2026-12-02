import { TAKEN_NICKNAME_LIST } from "@/features/mypage/mocks/NicknameMock";
import {
    normalizeNickname,
    validateNicknameInput,
    type NicknameCheckResult,
} from "@/features/mypage/model/MemberProfileEdit";

// 회원 서비스 닉네임 중복 API 연동 전 mock 검사다.
export function checkNicknameAvailability(
    nickname: string,
    currentNickname?: string,
): NicknameCheckResult {
    const validationError = validateNicknameInput(nickname);

    if (validationError) {
        return { ok: false, message: validationError };
    }

    const normalized = normalizeNickname(nickname);
    const current = normalizeNickname(currentNickname ?? "");

    if (current !== "" && normalized === current) {
        return { ok: true, message: "지금 쓰는 닉네임이에요." };
    }

    const taken = TAKEN_NICKNAME_LIST.some(
        (item) => item.toLowerCase() === normalized.toLowerCase(),
    );

    if (taken) {
        return { ok: false, message: "이미 사용 중인 닉네임이에요." };
    }

    return { ok: true, message: "사용 가능한 닉네임이에요." };
}
