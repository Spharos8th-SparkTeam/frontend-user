import { DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { createMediaS3Client } from "@/features/media/api/MediaS3Client";
import {
    discardMediaUploadGrant,
    readMediaUploadGrantFromToken,
    type MediaUploadGrant,
} from "@/features/media/api/MediaUploadGrantStore";
import {
    MEDIA_UPLOAD_MAX_BYTES,
    readProductMediaFileType,
    type ProductMediaFileType,
} from "@/features/media/model/MediaUpload";

export type VerifiedUploadedMedia = {
    objectKey: string;
    fileType: ProductMediaFileType;
    fileSize: number;
    contentType: string;
    grant: MediaUploadGrant;
};

export type VerifyUploadedMediaResult =
    | { ok: true; data: VerifiedUploadedMedia }
    | { ok: false; message: string; status: number };

function normalizeContentType(value: string | undefined): string {
    return (value ?? "").trim().toLowerCase().split(";")[0]?.trim() ?? "";
}

async function deleteUploadedObject(objectKey: string): Promise<void> {
    try {
        const { client, config } = createMediaS3Client();

        await client.send(
            new DeleteObjectCommand({
                Bucket: config.bucketName,
                Key: objectKey,
            }),
        );
    } catch {
        // 정리 실패는 TEMP 거절 결과와 분리한다.
    }
}

// TEMP 저장 전: 발급 grant 토큰·키 소유 + S3 HeadObject로 존재·크기·형식을 확인한다.
export async function verifyUploadedMediaObject(params: {
    memberId: string;
    objectKey: string;
    uploadGrant: string;
    declaredFileType: ProductMediaFileType;
    declaredFileSize: number;
}): Promise<VerifyUploadedMediaResult> {
    const memberId = params.memberId.trim();
    const objectKey = params.objectKey.trim();
    const { config } = createMediaS3Client();
    // 소유 검증은 grant(memberId+objectKey)로 한다. 경로에는 회원 UUID를 두지 않는다.
    const allowedPrefixes = [
        `${config.productUploadPrefix}/`,
        `${config.chatUploadPrefix}/`,
    ];
    const matchedPrefix = allowedPrefixes.find((prefix) => objectKey.startsWith(prefix));
    const relativeKey = matchedPrefix ? objectKey.slice(matchedPrefix.length) : "";

    // {product|chat}/{uuid}.ext 형태만 허용한다.
    if (relativeKey === "" || relativeKey.includes("/")) {
        return {
            ok: false,
            status: 403,
            message: "업로드 경로가 올바르지 않아요.",
        };
    }

    const grant = await readMediaUploadGrantFromToken(params.uploadGrant, {
        memberId,
        objectKey,
    });

    if (!grant) {
        return {
            ok: false,
            status: 403,
            message: "업로드 URL이 만료되었거나 이 계정에 발급된 키가 아니에요.",
        };
    }

    if (grant.fileSize !== params.declaredFileSize) {
        return {
            ok: false,
            status: 400,
            message: "업로드한 파일 크기가 발급 때와 달라요. 다시 올려 주세요.",
        };
    }

    let headContentLength: number | undefined;
    let headContentType: string;

    try {
        const { client } = createMediaS3Client();
        const head = await client.send(
            new HeadObjectCommand({
                Bucket: config.bucketName,
                Key: objectKey,
            }),
        );

        headContentLength =
            typeof head.ContentLength === "number" ? head.ContentLength : undefined;
        headContentType = normalizeContentType(head.ContentType);
    } catch (error) {
        const errorName = (error as { name?: string })?.name ?? "";
        const statusCode = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata
            ?.httpStatusCode;

        if (errorName === "NotFound" || errorName === "NoSuchKey" || statusCode === 404) {
            return {
                ok: false,
                status: 400,
                message: "S3에 파일이 없어요. 업로드가 끝난 뒤 다시 저장해 주세요.",
            };
        }

        return {
            ok: false,
            status: 502,
            message: "S3 파일 확인에 실패했어요. 잠시 후 다시 시도해 주세요.",
        };
    }

    if (headContentLength === undefined) {
        return {
            ok: false,
            status: 502,
            message: "S3 파일 크기를 확인하지 못했어요.",
        };
    }

    if (headContentLength > MEDIA_UPLOAD_MAX_BYTES) {
        discardMediaUploadGrant(objectKey);
        await deleteUploadedObject(objectKey);

        return {
            ok: false,
            status: 400,
            message: `파일은 최대 ${Math.floor(MEDIA_UPLOAD_MAX_BYTES / (1024 * 1024))}MB까지 올릴 수 있어요.`,
        };
    }

    if (headContentLength !== grant.fileSize) {
        discardMediaUploadGrant(objectKey);
        await deleteUploadedObject(objectKey);

        return {
            ok: false,
            status: 400,
            message: "업로드된 파일 크기가 허용 조건과 달라요. 다시 올려 주세요.",
        };
    }

    if (headContentType === "" || headContentType !== grant.contentType) {
        discardMediaUploadGrant(objectKey);
        await deleteUploadedObject(objectKey);

        return {
            ok: false,
            status: 400,
            message: "업로드된 파일 형식이 허용 조건과 달라요. 다시 올려 주세요.",
        };
    }

    const fileType = readProductMediaFileType(headContentType);

    if (!fileType || fileType !== params.declaredFileType) {
        return {
            ok: false,
            status: 400,
            message: "fileType이 업로드한 파일과 맞지 않아요.",
        };
    }

    return {
        ok: true,
        data: {
            objectKey,
            fileType,
            fileSize: headContentLength,
            contentType: headContentType,
            grant,
        },
    };
}
