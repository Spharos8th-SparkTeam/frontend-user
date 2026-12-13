import {
    createProfileImageReadUrl,
    readProfileObjectKey,
} from "@/features/mypage/api/CreateProfileImageReadUrl";
import { toDisplayProfileImageUrl } from "@/features/mypage/model/MemberProfileEdit";

// 서버에서만 호출. 저장 값은 S3 object key로 두고, 화면용 URL만 만든다.
export async function resolveMemberProfileImageUrl(
    profileImageKey: string | undefined,
): Promise<string | undefined> {
    if (!profileImageKey?.trim()) {
        return undefined;
    }

    const trimmed = profileImageKey.trim();

    if (trimmed.startsWith("data:image/")) {
        return trimmed;
    }

    if (readProfileObjectKey(trimmed)) {
        try {
            const signedUrl = await createProfileImageReadUrl(trimmed);

            if (signedUrl?.trim()) {
                return signedUrl.trim();
            }
        } catch {
            // Presigned 실패 시 공개 URL 폴백. private 버킷이면 브라우저에서 403일 수 있다.
        }
    }

    const displayUrl = toDisplayProfileImageUrl(trimmed);

    if (displayUrl) {
        return displayUrl;
    }

    // 프로필 object key가 아니면 공개 URL로 만들지 않는다. 잘못된 키는 로컬 사진 폴백에 맡긴다.
    return undefined;
}

// 상점·상세 표시용. 로컬에 남은 unsigned S3 URL도 프로필 object key면 Presigned GET으로 바꾼다.
export async function resolveSellerProfileDisplayImageUrl(
    imageUrl: string | undefined,
): Promise<string | undefined> {
    return resolveMemberProfileImageUrl(imageUrl);
}
