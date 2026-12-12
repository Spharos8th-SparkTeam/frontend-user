import { requestMediaUploadUrl } from "@/features/media/api/RequestMediaUploadUrl";
import { uploadMediaToS3 } from "@/features/media/api/UploadMediaToS3";
import { MEDIA_UPLOAD_PURPOSE } from "@/features/media/model/MediaUpload";
import { PROFILE_IMAGE_MAX_INPUT_BYTES } from "@/features/mypage/model/ProfileImage";

export type UploadProfileImageResult =
    | { ok: true; objectKey: string }
    | { ok: false; message: string };

function dataUrlToBlob(dataUrl: string): Blob | undefined {
    const commaIndex = dataUrl.indexOf(",");

    if (!dataUrl.startsWith("data:image/") || commaIndex < 0) {
        return undefined;
    }

    const header = dataUrl.slice(0, commaIndex);
    const payload = dataUrl.slice(commaIndex + 1);
    const mimeMatch = header.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64$/);

    if (!mimeMatch || payload === "") {
        return undefined;
    }

    try {
        const binary = atob(payload);
        const bytes = new Uint8Array(binary.length);

        for (let index = 0; index < binary.length; index += 1) {
            bytes[index] = binary.charCodeAt(index);
        }

        return new Blob([bytes], { type: mimeMatch[1] });
    } catch {
        return undefined;
    }
}

// 압축된 프로필 사진을 S3에 올리고 회원 PATCH용 object key를 돌려준다.
export async function uploadProfileImage(dataUrl: string): Promise<UploadProfileImageResult> {
    const blob = dataUrlToBlob(dataUrl.trim());

    if (!blob || blob.size <= 0) {
        return { ok: false, message: "프로필 사진을 업로드 형식으로 바꾸지 못했어요." };
    }

    if (blob.size > PROFILE_IMAGE_MAX_INPUT_BYTES) {
        return { ok: false, message: "사진 용량이 2MB를 넘어요. 더 작은 파일을 선택해 주세요." };
    }

    const contentType = blob.type === "image/png" ? "image/png" : "image/jpeg";
    const fileName = contentType === "image/png" ? "profile.png" : "profile.jpg";
    const urlResult = await requestMediaUploadUrl({
        contentType,
        fileName,
        fileSize: blob.size,
        purpose: MEDIA_UPLOAD_PURPOSE.PROFILE,
    });

    if (!urlResult.ok) {
        return { ok: false, message: urlResult.message };
    }

    const putResult = await uploadMediaToS3({
        uploadUrl: urlResult.data.uploadUrl,
        uploadHeaders: urlResult.data.uploadHeaders,
        file: blob,
    });

    if (!putResult.ok) {
        return { ok: false, message: putResult.message };
    }

    return { ok: true, objectKey: urlResult.data.objectKey };
}
