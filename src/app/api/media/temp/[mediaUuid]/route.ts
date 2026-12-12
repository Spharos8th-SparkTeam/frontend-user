import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { deleteProductMediaTemp } from "@/features/media/api/DeleteProductMediaTemp";
import { validateMediaUuid } from "@/features/media/model/MediaUpload";

type RouteContext = {
    params: Promise<{
        mediaUuid: string;
    }>;
};

// 판매 등록/수정 화면에서 개별 사진·동영상 제거 시 본인 활성 TEMP를 soft delete한다.
export async function DELETE(_request: Request, context: RouteContext) {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        return Response.json({ message: "로그인이 필요해요." }, { status: 401 });
    }

    const { mediaUuid: rawMediaUuid } = await context.params;
    const mediaUuid = validateMediaUuid(rawMediaUuid);

    if (!mediaUuid) {
        return Response.json({ message: "미디어 UUID가 올바르지 않아요." }, { status: 400 });
    }

    const result = await deleteProductMediaTemp({ memberId, mediaUuid });

    if (!result.ok) {
        const status =
            result.status === 401 || result.status === 403
                ? 401
                : result.status === 404
                  ? 404
                  : result.status === 503
                    ? 503
                    : result.status && result.status >= 400 && result.status < 600
                      ? result.status
                      : 502;

        return Response.json({ message: result.message }, { status });
    }

    return Response.json(result.data, { status: 200 });
}
