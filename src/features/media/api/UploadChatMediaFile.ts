import { readChatMediaContentType } from "@/features/chat/model/Chat";
import { requestMediaUploadUrl } from "@/features/media/api/RequestMediaUploadUrl";
import { uploadMediaToS3 } from "@/features/media/api/UploadMediaToS3";
import { MEDIA_UPLOAD_PURPOSE, readProductMediaFileType } from "@/features/media/model/MediaUpload";

export type UploadChatMediaFileResult =
    | {
          ok: true;
          objectKey: string;
      }
    | { ok: false; message: string };

// 채팅 미디어: URL 발급(chat/{memberId}/) → S3 PUT. 채팅은 mediaKeys(object key)만 쓰므로 상품 TEMP는 호출하지 않는다.
export async function uploadChatMediaFile(file: File): Promise<UploadChatMediaFileResult> {
    const contentType = readChatMediaContentType(file) ?? "";
    const fileType = readProductMediaFileType(contentType);

    if (!fileType) {
        return {
            ok: false,
            message: "png, jpg, jpeg, mp4, mov 파일만 업로드할 수 있어요.",
        };
    }

    const urlResult = await requestMediaUploadUrl({
        contentType,
        fileName: file.name,
        fileSize: file.size,
        purpose: MEDIA_UPLOAD_PURPOSE.CHAT,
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
    };
}
