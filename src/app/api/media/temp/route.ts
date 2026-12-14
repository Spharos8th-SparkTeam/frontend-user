import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { deleteAllProductMediaTemps } from "@/features/media/api/DeleteProductMediaTemp";
import {
    readMediaTempCompletion,
    saveMediaTempCompletion,
} from "@/features/media/api/MediaUploadGrantStore";
import { saveProductMediaTemp } from "@/features/media/api/SaveProductMediaTemp";
import { verifyUploadedMediaObject } from "@/features/media/api/VerifyUploadedMediaObject";
import { validateProductMediaTempSaveRequest } from "@/features/media/model/MediaUpload";

// S3 PUT 성공 후에만 호출한다. grant 토큰·HeadObject 검증 뒤 Next → 상품 서비스 TEMP 저장.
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

    // 응답 유실 후 재시도: 같은 회원·object key면 이전 TEMP 결과를 그대로 반환한다.
    const completed = await readMediaTempCompletion({
        memberId,
        objectKey: validated.data.fileName,
    });

    if (completed) {
        return Response.json(completed, { status: 200 });
    }

    let verified;

    try {
        verified = await verifyUploadedMediaObject({
            memberId,
            objectKey: validated.data.fileName,
            uploadGrant: validated.data.uploadGrant,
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
            message.includes("AUTH_SECRET") ||
            message.includes("JWT_SECRET_BASE64") ||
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

    // 검증 직후 다시 확인(동시 요청이 먼저 저장을 끝낸 경우).
    const completedAfterVerify = await readMediaTempCompletion({
        memberId,
        objectKey: verified.data.objectKey,
    });

    if (completedAfterVerify) {
        return Response.json(completedAfterVerify, { status: 200 });
    }

    const result = await saveProductMediaTemp({
        memberId,
        request: {
            fileType: verified.data.fileType,
            fileName: verified.data.objectKey,
            fileSize: verified.data.fileSize,
            uploadGrant: validated.data.uploadGrant,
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

    const remainingGrantSeconds = Math.max(
        1,
        Math.floor((verified.data.grant.expiresAtMs - Date.now()) / 1000),
    );

    await saveMediaTempCompletion({
        memberId,
        payload: result.data,
        maxAgeSeconds: remainingGrantSeconds,
    });

    return Response.json(result.data, { status: 201 });
}

// 판매 등록 취소·재진입 시 본인 활성 TEMP를 일괄 soft delete한다.
export async function DELETE() {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        return Response.json({ message: "로그인이 필요해요." }, { status: 401 });
    }

    const result = await deleteAllProductMediaTemps({ memberId });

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

    return Response.json(result.data, { status: 200 });
}
