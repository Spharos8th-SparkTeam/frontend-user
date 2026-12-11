import { createProfileImageReadUrl, readProfileObjectKey } from "@/features/mypage/api/CreateProfileImageReadUrl";
import { toDisplayProfileImageUrl } from "@/features/mypage/model/MemberProfileEdit";

// 서버에서만 호출. profile/ 키는 Presigned GET, 그 외는 기존 표시 URL 규칙을 쓴다.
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

    return toDisplayProfileImageUrl(trimmed);
}
