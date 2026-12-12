import {
    createProfileImageReadUrl,
    readProfileObjectKey,
} from "@/features/mypage/api/CreateProfileImageReadUrl";
import { resolveMediaObjectPublicUrl } from "@/features/media/api/MediaUploadConfig";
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

    // "string" 같은 플레이스홀더는 경로가 없어서 공개 URL로 만들지 않는다.
    if (!trimmed.includes("/")) {
        return undefined;
    }

    const publicUrl = resolveMediaObjectPublicUrl(trimmed).trim();

    return publicUrl || undefined;
}
