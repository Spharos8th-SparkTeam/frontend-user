import { uploadMediaToS3 } from "@/features/media/api/UploadMediaToS3";
import { requestProfileImageUploadUrl } from "@/features/mypage/api/RequestProfileImageUploadUrl";
import type { ProfileImageUploadFileResult } from "@/features/mypage/model/ProfileImageUpload";
import { isProfileImageUploadContentType } from "@/features/mypage/model/ProfileImageUpload";

// 프로필 사진: URL 발급 → S3 PUT. 상품 TEMP API는 거치지 않는다.
export async function uploadProfileImageFile(file: Blob): Promise<ProfileImageUploadFileResult> {
    const contentType = (file.type || "image/jpeg").trim().toLowerCase();

    if (!isProfileImageUploadContentType(contentType)) {
        return { ok: false, message: "png, jpg 파일만 업로드할 수 있어요." };
    }

    if (!(file instanceof Blob) || file.size <= 0) {
        return { ok: false, message: "업로드할 파일이 올바르지 않아요." };
    }

    const urlResult = await requestProfileImageUploadUrl({
        contentType,
        fileSize: file.size,
    });

    if (!urlResult.ok) {
        return { ok: false, message: urlResult.message };
    }

    const putResult = await uploadMediaToS3({
        uploadUrl: urlResult.data.uploadUrl,
        uploadHeaders: urlResult.data.uploadHeaders,
        file,
    });

    if (!putResult.ok) {
        return { ok: false, message: putResult.message };
    }

    return {
        ok: true,
        objectKey: urlResult.data.objectKey,
        publicUrl: urlResult.data.publicUrl,
        uploadGrant: urlResult.data.uploadGrant,
    };
}
