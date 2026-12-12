import type { MemberProfileDto } from "@/features/mypage/model/MemberProfile";

export const MEMBER_PROFILE_MISMATCH_MESSAGE =
    "회원 정보가 바뀌어 요청을 처리하지 못했어요. 다시 시도해 주세요.";

export type MemberProfileFailureReason = "member_mismatch";

export type GetMemberProfileResult =
    | { ok: true; profile: MemberProfileDto; imageUrl?: string }
    | { ok: false; message: string; reason?: MemberProfileFailureReason };

export type MemberProfileUpdateInput = {
    nickname: string;
    // 사진을 바꾼 요청에만 넣는다. 없으면 PATCH에서 profileImageKey를 생략한다.
    imageUrl?: string;
    // S3 업로드 후 object key. data URL은 서버에 보내지 않는다.
    profileImageKey?: string;
    imageTouched: boolean;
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
          remoteImageSaved: boolean;
      }
    | { ok: false; message: string; reason?: MemberProfileFailureReason };
