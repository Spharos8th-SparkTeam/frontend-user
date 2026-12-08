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
import {
    fetchProductDetailBody,
    isProductApiRecord,
} from "@/features/product/api/GetProductApi";

export type ReuseProductMediaAsTempResult =
    | { ok: true; data: ProductMediaTempSavePayload }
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

function readOwnedMediaMetaFromDetail(
    body: unknown,
    memberId: string,
    sourceFileName: string,
):
    | { ok: true; fileName: string; fileSize: number; fileType: ProductMediaFileType }
    | { ok: false; message: string; status?: number }
    | { ok: false; miss: true; sellerVerified: true } {
    if (!isProductApiRecord(body)) {
        return { ok: false, message: "상품 정보를 확인하지 못했어요.", status: 502 };
    }

    const sellerUuid =
        typeof body.sellerUuid === "string" ? body.sellerUuid.trim() : "";

    if (sellerUuid === "" || sellerUuid !== memberId) {
        return { ok: false, message: "내가 등록한 상품의 미디어만 다시 쓸 수 있어요.", status: 403 };
    }

    if (!Array.isArray(body.medias)) {
        return { ok: false, miss: true, sellerVerified: true };
    }

    for (const item of body.medias) {
        if (!isProductApiRecord(item)) {
            continue;
        }

        const fileName = typeof item.fileName === "string" ? item.fileName.trim() : "";

        if (fileName !== sourceFileName) {
            continue;
        }

        const fileTypeRaw =
            typeof item.fileType === "string" ? item.fileType.trim().toUpperCase() : "";
        const fileSize = typeof item.fileSize === "number" ? item.fileSize : Number(item.fileSize);

        if (fileTypeRaw !== "IMAGE" && fileTypeRaw !== "VIDEO") {
            return { ok: false, message: "지원하지 않는 미디어 형식이에요." };
        }

        if (!Number.isFinite(fileSize) || !Number.isInteger(fileSize) || fileSize <= 0) {
            return { ok: false, message: "미디어 파일 크기가 올바르지 않아요." };
        }

        return {
            ok: true,
            fileName,
            fileSize,
            fileType: fileTypeRaw === "VIDEO" ? "VIDEO" : "IMAGE",
        };
    }

    // 직전 수정으로 product_media 키가 바뀌었는데 화면 state가 옛 키를 들고 있는 경우.
    return { ok: false, miss: true, sellerVerified: true };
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

// 수정 시 기존 product_media S3 키를 새 object key로 복사한 뒤 TEMP를 만든다.
// 같은 키를 재쓰면 soft delete 스케줄러가 살아 있는 파일을 지울 수 있어 복사한다.
export async function reuseProductMediaAsTemp(input: {
    productUuid: string;
    sourceFileName: string;
}): Promise<ReuseProductMediaAsTempResult> {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        return { ok: false, message: "로그인이 필요해요.", status: 401 };
    }

    const productUuid = input.productUuid.trim();
    const sourceFileName = input.sourceFileName.trim();

    if (productUuid.length !== 36 || sourceFileName === "") {
        return { ok: false, message: "미디어 정보가 올바르지 않아요." };
    }

    let detailBody: unknown;

    try {
        detailBody = await fetchProductDetailBody(productUuid);
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error && error.message.trim() !== ""
                    ? error.message.trim()
                    : "상품 정보를 불러오지 못했어요.",
        };
    }

    if (detailBody === undefined) {
        return { ok: false, message: "상품을 찾지 못했어요.", status: 404 };
    }

    const fromDetail = readOwnedMediaMetaFromDetail(detailBody, memberId, sourceFileName);
    let owned:
        | { ok: true; fileName: string; fileSize: number; fileType: ProductMediaFileType }
        | { ok: false; message: string; status?: number };

    if (fromDetail.ok === true) {
        owned = fromDetail;
    } else if ("miss" in fromDetail && fromDetail.miss) {
        // 상세 medias에 옛 키가 없어도, 내 업로드 prefix + S3 객체가 있으면 TEMP로 재등록한다.
        owned = await readOwnedMediaMetaFromS3(memberId, sourceFileName);
    } else {
        owned = fromDetail;
    }

    if (!owned.ok) {
        return owned;
    }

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
