"use server";

import { CopyObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { readAuthorizedMemberId } from "@/features/auth/api/AuthSessionCookie";
import { createMediaUploadUrl } from "@/features/media/api/CreateMediaUploadUrl";
import { createMediaS3Client } from "@/features/media/api/MediaS3Client";
import { readMediaS3Config } from "@/features/media/api/MediaUploadConfig";
import {
    readMediaTempCompletion,
    saveMediaTempCompletion,
} from "@/features/media/api/MediaUploadGrantStore";
import {
    readProductMediaReuseGrant,
    type ProductMediaReuseGrantMedia,
} from "@/features/media/api/ProductMediaReuseGrant";
import { saveProductMediaTemp } from "@/features/media/api/SaveProductMediaTemp";
import { verifyUploadedMediaObject } from "@/features/media/api/VerifyUploadedMediaObject";
import {
    type ProductMediaFileType,
    type ProductMediaTempSavePayload,
} from "@/features/media/model/MediaUpload";

export type ReuseProductMediaAsTempResult =
    | { ok: true; data: ProductMediaTempSavePayload }
    | { ok: false; message: string; status?: number };

export type ReuseProductMediaSource = {
    sourceFileName: string;
    // 수정 화면 medias·reuse grant에서 받은 값. 있으면 S3 Head 없이 TEMP를 만들 수 있다.
    fileSize?: number;
    fileType?: ProductMediaFileType;
};

export type ReuseProductMediasAsTempResult =
    | { ok: true; items: ProductMediaTempSavePayload[] }
    | { ok: false; message: string; status?: number };

const PRODUCT_MEDIA_REUSE_MIN_COUNT = 1;
const PRODUCT_MEDIA_REUSE_MAX_COUNT = 10;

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

function isDefiniteTempReject(status: number | undefined): boolean {
    return status === 400 || status === 401 || status === 403 || status === 404;
}

function isTransientTempFailure(status: number | undefined): boolean {
    return (
        status === undefined ||
        status === 408 ||
        status === 502 ||
        status === 503 ||
        status === 504
    );
}

async function deleteCopiedMediaObject(objectKey: string): Promise<void> {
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

function readKnownMediaMeta(
    memberId: string,
    source: ReuseProductMediaSource,
):
    | { ok: true; fileName: string; fileSize: number; fileType: ProductMediaFileType }
    | { ok: false; message: string; status?: number }
    | undefined {
    const sourceFileName = source.sourceFileName.trim();
    const expectedPrefix = `${readMediaS3Config().productUploadPrefix}/${memberId}/`;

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

async function registerCopiedMediaAsTemp(params: {
    memberId: string;
    objectKey: string;
    fileType: ProductMediaFileType;
    fileSize: number;
    uploadGrant: string;
    grantExpiresAtMs: number;
}): Promise<ReuseProductMediaAsTempResult> {
    const completed = await readMediaTempCompletion({
        memberId: params.memberId,
        objectKey: params.objectKey,
    });

    if (completed) {
        return { ok: true, data: completed };
    }

    const request = {
        fileType: params.fileType,
        fileName: params.objectKey,
        fileSize: params.fileSize,
        uploadGrant: params.uploadGrant,
    };

    const saveCompletion = async (data: ProductMediaTempSavePayload) => {
        const remainingGrantSeconds = Math.max(
            1,
            Math.floor((params.grantExpiresAtMs - Date.now()) / 1000),
        );

        await saveMediaTempCompletion({
            memberId: params.memberId,
            payload: data,
            maxAgeSeconds: remainingGrantSeconds,
        });
    };

    const saved = await saveProductMediaTemp({
        memberId: params.memberId,
        request,
    });

    if (saved.ok) {
        await saveCompletion(saved.data);
        return saved;
    }

    if (isDefiniteTempReject(saved.status)) {
        await deleteCopiedMediaObject(params.objectKey);
        return saved;
    }

    // 타임아웃·일시 실패: 등록 여부(완료 쿠키)를 다시 보고, 없으면 같은 키로 한 번 더 저장한다.
    if (isTransientTempFailure(saved.status)) {
        const completedAfterTimeout = await readMediaTempCompletion({
            memberId: params.memberId,
            objectKey: params.objectKey,
        });

        if (completedAfterTimeout) {
            return { ok: true, data: completedAfterTimeout };
        }

        const retried = await saveProductMediaTemp({
            memberId: params.memberId,
            request,
        });

        if (retried.ok) {
            await saveCompletion(retried.data);
            return retried;
        }

        if (isDefiniteTempReject(retried.status) || isTransientTempFailure(retried.status)) {
            await deleteCopiedMediaObject(params.objectKey);
        }

        return retried;
    }

    await deleteCopiedMediaObject(params.objectKey);
    return saved;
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
        await deleteCopiedMediaObject(upload.objectKey);
        return {
            ok: false,
            status: verified.status,
            message: verified.message,
        };
    }

    return registerCopiedMediaAsTemp({
        memberId,
        objectKey: verified.data.objectKey,
        fileType: verified.data.fileType,
        fileSize: verified.data.fileSize,
        uploadGrant: upload.uploadGrant,
        grantExpiresAtMs: verified.data.grant.expiresAtMs,
    });
}

function resolveSourceAgainstProductMedias(
    memberId: string,
    source: ReuseProductMediaSource,
    allowedByFileName: Map<string, ProductMediaReuseGrantMedia>,
):
    | { ok: true; fileName: string; fileSize: number; fileType: ProductMediaFileType }
    | { ok: false; message: string; status?: number } {
    const sourceFileName = source.sourceFileName.trim();

    if (sourceFileName === "") {
        return { ok: false, message: "미디어 정보가 올바르지 않아요." };
    }

    const expectedPrefix = `${readMediaS3Config().productUploadPrefix}/${memberId}/`;

    if (!sourceFileName.startsWith(expectedPrefix)) {
        return {
            ok: false,
            status: 403,
            message: "이 계정으로 올린 파일이 아니에요.",
        };
    }

    const allowed = allowedByFileName.get(sourceFileName);

    if (!allowed) {
        return {
            ok: false,
            status: 403,
            message: "이 상품에 등록된 미디어만 다시 쓸 수 있어요.",
        };
    }

    // 메타는 서버 grant 값을 쓴다. 클라이언트 fileSize·fileType은 위조될 수 있다.
    const known = readKnownMediaMeta(memberId, {
        sourceFileName,
        fileSize: allowed.fileSize,
        fileType: allowed.fileType,
    });

    if (!known || !known.ok) {
        return (
            known ?? {
                ok: false,
                message: "미디어 정보가 올바르지 않아요.",
            }
        );
    }

    return known;
}

// 수정 시 기존 product_media S3 키를 새 object key로 복사한 뒤 TEMP를 만든다.
// 같은 키를 재쓰면 soft delete 스케줄러가 살아 있는 파일을 지울 수 있어 복사한다.
// 상세 GET은 조회수를 올리므로 쓰지 않는다. 수정 페이지에서 발급한 reuse grant로 소유·키를 검증한다.
export async function reuseProductMediasAsTemp(input: {
    productUuid: string;
    // 호환용. 소유 검증에는 쓰지 않는다(클라이언트 입력이라 위조 가능).
    sellerUuid?: string;
    mediaReuseGrant: string;
    sources: ReuseProductMediaSource[];
}): Promise<ReuseProductMediasAsTempResult> {
    const memberId = await readAuthorizedMemberId();

    if (!memberId) {
        return { ok: false, message: "로그인이 필요해요.", status: 401 };
    }

    const productUuid = input.productUuid.trim();

    if (productUuid.length !== 36) {
        return { ok: false, message: "상품 정보가 올바르지 않아요." };
    }

    if (
        input.sources.length < PRODUCT_MEDIA_REUSE_MIN_COUNT ||
        input.sources.length > PRODUCT_MEDIA_REUSE_MAX_COUNT
    ) {
        return {
            ok: false,
            message: `미디어는 ${PRODUCT_MEDIA_REUSE_MIN_COUNT}~${PRODUCT_MEDIA_REUSE_MAX_COUNT}개까지 올릴 수 있어요.`,
        };
    }

    let grant;

    try {
        grant = await readProductMediaReuseGrant(input.mediaReuseGrant, {
            memberId,
            productUuid,
        });
    } catch (error) {
        return {
            ok: false,
            status: 503,
            message:
                error instanceof Error && error.message.trim() !== ""
                    ? error.message.trim()
                    : "미디어 재사용 권한을 확인하지 못했어요.",
        };
    }

    if (!grant) {
        return {
            ok: false,
            status: 403,
            message: "미디어 재사용 권한이 없어요. 수정 페이지를 새로고침한 뒤 다시 저장해 주세요.",
        };
    }

    const allowedByFileName = new Map(
        grant.medias.map((item) => [item.fileName, item] as const),
    );
    const ownedSources: {
        fileName: string;
        fileSize: number;
        fileType: ProductMediaFileType;
    }[] = [];

    // S3 복사 전에 배치 전체를 검증한다.
    for (const source of input.sources) {
        const resolved = resolveSourceAgainstProductMedias(
            memberId,
            source,
            allowedByFileName,
        );

        if (!resolved.ok) {
            return resolved;
        }

        ownedSources.push(resolved);
    }

    const items: ProductMediaTempSavePayload[] = [];

    for (const owned of ownedSources) {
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
    sellerUuid?: string;
    mediaReuseGrant: string;
    sourceFileName: string;
    fileSize?: number;
    fileType?: ProductMediaFileType;
}): Promise<ReuseProductMediaAsTempResult> {
    const result = await reuseProductMediasAsTemp({
        productUuid: input.productUuid,
        sellerUuid: input.sellerUuid,
        mediaReuseGrant: input.mediaReuseGrant,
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
