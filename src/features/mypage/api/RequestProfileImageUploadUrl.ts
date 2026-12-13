import {
    PROFILE_IMAGE_UPLOAD_URL_PATH,
    type ProfileImageUploadUrlPayload,
    type ProfileImageUploadUrlRequest,
    type ProfileImageUploadUrlResult,
    validateProfileImageUploadUrlRequest,
} from "@/features/mypage/model/ProfileImageUpload";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function readErrorMessage(body: unknown, fallback: string): string {
    if (!isRecord(body)) {
        return fallback;
    }

    if (typeof body.message === "string" && body.message.trim() !== "") {
        return body.message.trim();
    }

    return fallback;
}

function readUploadUrlPayload(body: unknown): ProfileImageUploadUrlPayload | undefined {
    if (!isRecord(body)) {
        return undefined;
    }

    const uploadUrl = typeof body.uploadUrl === "string" ? body.uploadUrl.trim() : "";
    const objectKey = typeof body.objectKey === "string" ? body.objectKey.trim() : "";
    const publicUrl = typeof body.publicUrl === "string" ? body.publicUrl.trim() : "";
    const contentType = typeof body.contentType === "string" ? body.contentType.trim() : "";
    const expiresIn = typeof body.expiresIn === "number" ? body.expiresIn : Number.NaN;
    const uploadGrant = typeof body.uploadGrant === "string" ? body.uploadGrant.trim() : "";
    const uploadHeaders = isRecord(body.uploadHeaders) ? body.uploadHeaders : undefined;
    const headerContentType =
        uploadHeaders && typeof uploadHeaders["Content-Type"] === "string"
            ? uploadHeaders["Content-Type"].trim()
            : "";

    if (
        uploadUrl === "" ||
        objectKey === "" ||
        contentType === "" ||
        uploadGrant === "" ||
        !Number.isFinite(expiresIn) ||
        expiresIn <= 0 ||
        headerContentType === ""
    ) {
        return undefined;
    }

    return {
        uploadUrl,
        objectKey,
        publicUrl,
        contentType,
        expiresIn,
        uploadGrant,
        uploadHeaders: {
            "Content-Type": headerContentType,
        },
    };
}

export async function requestProfileImageUploadUrl(
    input: ProfileImageUploadUrlRequest,
): Promise<ProfileImageUploadUrlResult> {
    const validated = validateProfileImageUploadUrlRequest(input);

    if (!validated.ok) {
        return { ok: false, message: validated.message };
    }

    let response: Response;

    try {
        response = await fetch(PROFILE_IMAGE_UPLOAD_URL_PATH, {
            method: "POST",
            credentials: "same-origin",
            headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
            },
            body: JSON.stringify(validated.data),
            cache: "no-store",
        });
    } catch {
        return { ok: false, message: "업로드 URL 요청에 실패했어요. 네트워크를 확인해 주세요." };
    }

    let body: unknown;

    try {
        body = await response.json();
    } catch {
        body = undefined;
    }

    if (!response.ok) {
        return {
            ok: false,
            status: response.status,
            message: readErrorMessage(
                body,
                response.status === 401
                    ? "로그인이 필요해요."
                    : "업로드 URL을 받지 못했어요. 잠시 후 다시 시도해 주세요.",
            ),
        };
    }

    const data = readUploadUrlPayload(body);

    if (!data) {
        return { ok: false, message: "업로드 URL 응답 형식이 올바르지 않아요." };
    }

    return { ok: true, data };
}
