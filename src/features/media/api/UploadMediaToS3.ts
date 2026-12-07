import type { MediaS3UploadInput, MediaS3UploadResult } from "@/features/media/model/MediaUpload";

// 브라우저 → S3. Presigned URL로 파일을 직접 PUT한다. Next·미디어 서비스를 거치지 않는다.
export async function uploadMediaToS3(input: MediaS3UploadInput): Promise<MediaS3UploadResult> {
    const uploadUrl = input.uploadUrl.trim();
    const contentType = input.uploadHeaders["Content-Type"]?.trim() ?? "";

    if (uploadUrl === "") {
        return { ok: false, message: "업로드 URL이 없어요." };
    }

    if (contentType === "") {
        return { ok: false, message: "업로드 Content-Type이 없어요." };
    }

    if (!(input.file instanceof Blob) || input.file.size <= 0) {
        return { ok: false, message: "업로드할 파일이 올바르지 않아요." };
    }

    let response: Response;

    try {
        response = await fetch(uploadUrl, {
            method: "PUT",
            headers: {
                "Content-Type": contentType,
            },
            body: input.file,
            // S3 Presigned URL에는 앱 쿠키를 보내지 않는다.
            credentials: "omit",
            cache: "no-store",
        });
    } catch {
        return {
            ok: false,
            message: "S3 업로드에 실패했어요. 네트워크 또는 버킷 CORS 설정을 확인해 주세요.",
        };
    }

    if (!response.ok) {
        return {
            ok: false,
            status: response.status,
            message:
                response.status === 403
                    ? "S3 업로드가 거절됐어요. URL 만료·파일 크기·Content-Type을 확인해 주세요."
                    : `S3 업로드에 실패했어요. (${response.status})`,
        };
    }

    return { ok: true };
}
