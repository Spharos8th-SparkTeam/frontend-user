import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { createProfileImageUploadUrl } from "@/features/mypage/api/CreateProfileImageUploadUrl";
import { validateProfileImageUploadUrlRequest } from "@/features/mypage/model/ProfileImageUpload";

export async function POST(request: Request) {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        return Response.json({ message: "로그인이 필요해요." }, { status: 401 });
    }

    let body: unknown;

    try {
        body = await request.json();
    } catch {
        return Response.json({ message: "업로드 요청 본문이 올바르지 않아요." }, { status: 400 });
    }

    const validated = validateProfileImageUploadUrlRequest(body);

    if (!validated.ok) {
        return Response.json({ message: validated.message }, { status: 400 });
    }

    try {
        const payload = await createProfileImageUploadUrl(validated.data);

        return Response.json(payload, { status: 200 });
    } catch (error) {
        const message =
            error instanceof Error && error.message.trim() !== ""
                ? error.message.trim()
                : "업로드 URL 발급에 실패했어요.";

        if (
            message.includes("AWS_") ||
            message.includes("S3_BUCKET_NAME") ||
            message.includes("없습니다") ||
            message.includes("S3 설정")
        ) {
            return Response.json(
                { message: "프로필 사진 업로드 설정이 준비되지 않았어요." },
                { status: 503 },
            );
        }

        return Response.json({ message: "업로드 URL 발급에 실패했어요." }, { status: 500 });
    }
}
