"use server";

import { CopyObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { createMediaUploadUrl } from "@/features/media/api/CreateMediaUploadUrl";
import { createMediaS3Client } from "@/features/media/api/MediaS3Client";
import { saveProductMediaTemp } from "@/features/media/api/SaveProductMediaTemp";
import { verifyUploadedMediaObject } from "@/features/media/api/VerifyUploadedMediaObject";
import {
    readProductMediaFileType,
    type ProductMediaFileType,
    type ProductMediaTempSavePayload,
} from "@/features/media/model/MediaUpload";

export type ReuseProductMediaAsTempResult =
    | { ok: true; data: ProductMediaTempSavePayload }
    | { ok: false; message: string; status?: number };

export type ReuseProductMediaSource = {
    sourceFileName: string;
    // 수정 화면 medias에서 받은 값. 있으면 S3 Head만으로도 TEMP를 만들 수 있다.
    fileSize?: number;
    fileType?: ProductMediaFileType;
};

export type ReuseProductMediasAsTempResult =
    | { ok: true; items: ProductMediaTempSavePayload[] }
    | { ok: false; message: string; status?: number };

function contentTypeForFileName(
    fileName: string,
    fileType: ProductMediaFileType,
): string | undefined {
    const extension = fileName.includes(".")
        ? fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase()
        : "";

    if (fileType === "IMAGE") {
        if (extension === "png") {
            return "image/png";
        }

        if (extension === "jpg" || extension === "jpeg") {
            return "image/jpeg";
        }

        return undefined;
    }

    if (extension === "mp4") {
        return "video/mp4";
    }

    if (extension === "mov") {
        return "video/quicktime";
    }

    return undefined;
}

function normalizeContentType(value: string | undefined): string {
    return (value ?? "").trim().toLowerCase().split(";")[0]?.trim() ?? "";
}

function readKnownMediaMeta(
    memberId: string,
    source: ReuseProductMediaSource,
):
    | { ok: true; fileName: string; fileSize: number; fileType: ProductMediaFileType }
    | { ok: false; message: string; status?: number }
    | undefined {
    const sourceFileName = source.sourceFileName.trim();
    const expectedPrefix = `${process.env.S3_UPLOAD_PREFIX?.trim() || "uploads"}/${memberId}/`;

    if (!sourceFileName.startsWith(expectedPrefix)) {
        return {
            ok: false,
            status: 403,
            message: "이 계정으로 올린 파일이 아니에요.",
        };
    }

    const fileType = source.fileType;
    const fileSize = source.fileSize;

    if (!fileType || fileSize === undefined) {
        return undefined;
    }

    if (fileType !== "IMAGE" && fileType !== "VIDEO") {
        return { ok: false, message: "지원하지 않는 미디어 형식이에요." };
    }

    if (!Number.isFinite(fileSize) || !Number.isInteger(fileSize) || fileSize <= 0) {
        return { ok: false, message: "미디어 파일 크기가 올바르지 않아요." };
    }

    return {
        ok: true,
        fileName: sourceFileName,
        fileSize,
        fileType,
    };
}

async function readOwnedMediaMetaFromS3(
    memberId: string,
    sourceFileName: string,
): Promise<
    | { ok: true; fileName: string; fileSize: number; fileType: ProductMediaFileType }
    | { ok: false; message: string; status?: number }
> {
    const { client, config } = createMediaS3Client();
    const expectedPrefix = `${config.uploadPrefix}/${memberId}/`;

    if (!sourceFileName.startsWith(expectedPrefix)) {
        return {
            ok: false,
            status: 403,
            message: "이 계정으로 올린 파일이 아니에요.",
        };
    }

    try {
        const head = await client.send(
            new HeadObjectCommand({
                Bucket: config.bucketName,
                Key: sourceFileName,
            }),
        );

        const fileSize =
            typeof head.ContentLength === "number" ? head.ContentLength : Number.NaN;
        const contentType = normalizeContentType(head.ContentType);
        const fileType = readProductMediaFileType(contentType);

        if (!Number.isFinite(fileSize) || !Number.isInteger(fileSize) || fileSize <= 0) {
            return { ok: false, message: "S3 파일 크기를 확인하지 못했어요." };
        }

        if (!fileType) {
            return { ok: false, message: "지원하지 않는 미디어 형식이에요." };
        }

        return {
            ok: true,
            fileName: sourceFileName,
            fileSize,
            fileType,
        };
    } catch (error) {
        const errorName = (error as { name?: string })?.name ?? "";
        const statusCode = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata
            ?.httpStatusCode;

        if (errorName === "NotFound" || errorName === "NoSuchKey" || statusCode === 404) {
            return {
                ok: false,
                status: 404,
                message:
                    "상품 미디어가 바뀌었어요. 수정 페이지를 새로고침한 뒤 다시 저장해 주세요.",
            };
        }

        return {
            ok: false,
            status: 502,
            message: "S3 파일 확인에 실패했어요. 잠시 후 다시 시도해 주세요.",
        };
    }
}

async function copyOwnedMediaAsTemp(
    memberId: string,
    owned: { fileName: string; fileSize: number; fileType: ProductMediaFileType },
): Promise<ReuseProductMediaAsTempResult> {
    const contentType = contentTypeForFileName(owned.fileName, owned.fileType);

    if (!contentType) {
        return { ok: false, message: "미디어 확장자를 확인하지 못했어요." };
    }

    let upload;

    try {
        upload = await createMediaUploadUrl({
            memberId,
            request: {
                contentType,
                fileName: owned.fileName,
                fileSize: owned.fileSize,
            },
        });
    } catch (error) {
        return {
            ok: false,
            status: 503,
            message:
                error instanceof Error && error.message.trim() !== ""
                    ? error.message.trim()
                    : "미디어 업로드 URL을 만들지 못했어요.",
        };
    }

    try {
        const { client, config } = createMediaS3Client();

        await client.send(
            new CopyObjectCommand({
                Bucket: config.bucketName,
                // CopySource는 bucket/key. 키에 예약 문자가 있으면 인코딩한다.
                CopySource: `${config.bucketName}/${owned.fileName
                    .split("/")
                    .map((segment) => encodeURIComponent(segment))
                    .join("/")}`,
                Key: upload.objectKey,
                ContentType: contentType,
                MetadataDirective: "REPLACE",
            }),
        );
    } catch {
        return {
            ok: false,
            message: "기존 미디어를 복사하지 못했어요. 잠시 후 다시 시도해 주세요.",
        };
    }

    const verified = await verifyUploadedMediaObject({
        memberId,
        objectKey: upload.objectKey,
        uploadGrant: upload.uploadGrant,
        declaredFileType: owned.fileType,
        declaredFileSize: owned.fileSize,
    });

    if (!verified.ok) {
        return {
            ok: false,
            status: verified.status,
            message: verified.message,
        };
    }

    return saveProductMediaTemp({
        memberId,
        request: {
            fileType: verified.data.fileType,
            fileName: verified.data.objectKey,
            fileSize: verified.data.fileSize,
            uploadGrant: upload.uploadGrant,
        },
    });
}

// 수정 시 기존 product_media S3 키를 새 object key로 복사한 뒤 TEMP를 만든다.
// 같은 키를 재쓰면 soft delete 스케줄러가 살아 있는 파일을 지울 수 있어 복사한다.
// 상세 GET은 조회수를 올리므로 쓰지 않는다. 판매자 UUID·S3 소유·수정 화면 medias로 한 번에 확인한다.
export async function reuseProductMediasAsTemp(input: {
    productUuid: string;
    sellerUuid: string;
    sources: ReuseProductMediaSource[];
}): Promise<ReuseProductMediasAsTempResult> {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        return { ok: false, message: "로그인이 필요해요.", status: 401 };
    }

    const productUuid = input.productUuid.trim();
    const sellerUuid = input.sellerUuid.trim();

    if (productUuid.length !== 36 || sellerUuid === "") {
        return { ok: false, message: "상품 정보가 올바르지 않아요." };
    }

    // 판매자 본인만 수정 미디어를 다시 쓸 수 있다. 공개 상세 GET(조회수+) 대신 로그인·판매자 UUID로 소유권을 본다.
    if (sellerUuid !== memberId) {
        return {
            ok: false,
            message: "내가 등록한 상품의 미디어만 다시 쓸 수 있어요.",
            status: 403,
        };
    }

    if (input.sources.length === 0) {
        return { ok: false, message: "다시 올릴 미디어가 없어요." };
    }

    const items: ProductMediaTempSavePayload[] = [];

    for (const source of input.sources) {
        const sourceFileName = source.sourceFileName.trim();

        if (sourceFileName === "") {
            return { ok: false, message: "미디어 정보가 올바르지 않아요." };
        }

        const known = readKnownMediaMeta(memberId, {
            sourceFileName,
            fileSize: source.fileSize,
            fileType: source.fileType,
        });
        const owned = known ?? (await readOwnedMediaMetaFromS3(memberId, sourceFileName));

        if (!owned.ok) {
            return owned;
        }

        const copied = await copyOwnedMediaAsTemp(memberId, owned);

        if (!copied.ok) {
            return copied;
        }

        items.push(copied.data);
    }

    return { ok: true, items };
}

// 단건 호환. 배치 경로를 쓰는 화면은 reuseProductMediasAsTemp를 우선한다.
export async function reuseProductMediaAsTemp(input: {
    productUuid: string;
    sellerUuid: string;
    sourceFileName: string;
    fileSize?: number;
    fileType?: ProductMediaFileType;
}): Promise<ReuseProductMediaAsTempResult> {
    const result = await reuseProductMediasAsTemp({
        productUuid: input.productUuid,
        sellerUuid: input.sellerUuid,
        sources: [
            {
                sourceFileName: input.sourceFileName,
                fileSize: input.fileSize,
                fileType: input.fileType,
            },
        ],
    });

    if (!result.ok) {
        return result;
    }

    const data = result.items[0];

    if (!data) {
        return { ok: false, message: "미디어를 TEMP로 준비하지 못했어요." };
    }

    return { ok: true, data };
}
