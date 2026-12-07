import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { saveProductMediaTemp } from "@/features/media/api/SaveProductMediaTemp";
import { validateProductMediaTempSaveRequest } from "@/features/media/model/MediaUpload";

// S3 PUT 성공 후에만 호출한다. Next → 상품 서비스 TEMP 메타 저장.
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

    const result = await saveProductMediaTemp({
        memberId,
        request: validated.data,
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

    return Response.json(result.data, { status: 201 });
}
