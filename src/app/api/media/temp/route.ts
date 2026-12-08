import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { consumeMediaUploadGrant } from "@/features/media/api/MediaUploadGrantStore";
import { saveProductMediaTemp } from "@/features/media/api/SaveProductMediaTemp";
import { verifyUploadedMediaObject } from "@/features/media/api/VerifyUploadedMediaObject";
import { validateProductMediaTempSaveRequest } from "@/features/media/model/MediaUpload";

// S3 PUT 성공 후에만 호출한다. 발급 키·HeadObject 검증 뒤 Next → 상품 서비스 TEMP 저장.
export async function POST(request: Request) {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        return Response.json({ message: "로그인이 필요해요." }, { status: 401 });
    }

    let body: unknown;

    try {
        body = await request.json();
    } catch {
        return Response.json(
            { message: "임시 미디어 저장 요청 본문이 올바르지 않아요." },
            { status: 400 },
        );
    }

    const validated = validateProductMediaTempSaveRequest(body);

    if (!validated.ok) {
        return Response.json({ message: validated.message }, { status: 400 });
    }

    let verified;

    try {
        verified = await verifyUploadedMediaObject({
            memberId,
            objectKey: validated.data.fileName,
            declaredFileType: validated.data.fileType,
            declaredFileSize: validated.data.fileSize,
        });
    } catch (error) {
        const message =
            error instanceof Error && error.message.trim() !== ""
                ? error.message.trim()
                : "업로드 파일 확인에 실패했어요.";

        if (
            message.includes("AWS_") ||
            message.includes("S3_BUCKET_NAME") ||
            message.includes("없습니다")
        ) {
            return Response.json(
                { message: "미디어 업로드 설정이 준비되지 않았어요." },
                { status: 503 },
            );
        }

        return Response.json({ message: "업로드 파일 확인에 실패했어요." }, { status: 500 });
    }

    if (!verified.ok) {
        return Response.json({ message: verified.message }, { status: verified.status });
    }

    const result = await saveProductMediaTemp({
        memberId,
        request: {
            fileType: verified.data.fileType,
            fileName: verified.data.objectKey,
            // 클라이언트가 보낸 값이 아니라 S3에서 확인한 크기를 저장한다.
            fileSize: verified.data.fileSize,
        },
    });

    if (!result.ok) {
        const status =
            result.status === 401 || result.status === 403
                ? 401
                : result.status === 503
                  ? 503
                  : result.status && result.status >= 400 && result.status < 600
                    ? result.status
                    : 502;

        return Response.json({ message: result.message }, { status });
    }

    consumeMediaUploadGrant(verified.data.objectKey);

    return Response.json(result.data, { status: 201 });
}
