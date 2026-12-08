import { requestMediaUploadUrl } from "@/features/media/api/RequestMediaUploadUrl";
import { requestProductMediaTempSave } from "@/features/media/api/RequestProductMediaTempSave";
import { uploadMediaToS3 } from "@/features/media/api/UploadMediaToS3";
import {
    readProductMediaFileType,
    type ProductMediaTempSavePayload,
} from "@/features/media/model/MediaUpload";

export type UploadSellMediaFileResult =
    | {
          ok: true;
          objectKey: string;
          temp: ProductMediaTempSavePayload;
      }
    | { ok: false; message: string };

// 판매 등록 미디어: URL 발급 → S3 PUT → TEMP 저장. PUT 실패 시 TEMP를 호출하지 않는다.
export async function uploadSellMediaFile(file: File): Promise<UploadSellMediaFileResult> {
    const contentType = file.type.trim().toLowerCase();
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

    const tempResult = await requestProductMediaTempSave({
        fileType,
        fileName: urlResult.data.objectKey,
        fileSize: file.size,
        uploadGrant: urlResult.data.uploadGrant,
    });

    if (!tempResult.ok) {
        return { ok: false, message: tempResult.message };
    }

    return {
        ok: true,
        objectKey: urlResult.data.objectKey,
        temp: tempResult.data,
    };
}
