import { MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS } from "@/features/media/model/MediaUpload";

// URL 발급 시 회원·키·크기·형식을 묶어두어 TEMP 저장 때 소유권을 확인한다.
// 프로세스 메모리 기준. 다중 인스턴스면 공유 저장소로 바꿔야 한다.

export type MediaUploadGrant = {
    memberId: string;
    objectKey: string;
    contentType: string;
    fileSize: number;
    expiresAtMs: number;
};

const grantsByObjectKey = new Map<string, MediaUploadGrant>();

function purgeExpiredGrants(nowMs: number): void {
    for (const [objectKey, grant] of grantsByObjectKey) {
        if (grant.expiresAtMs <= nowMs) {
            grantsByObjectKey.delete(objectKey);
        }
    }
}

export function saveMediaUploadGrant(input: {
    memberId: string;
    objectKey: string;
    contentType: string;
    fileSize: number;
    expiresInSeconds?: number;
}): MediaUploadGrant {
    const nowMs = Date.now();
    purgeExpiredGrants(nowMs);

    const expiresInSeconds = input.expiresInSeconds ?? MEDIA_UPLOAD_URL_EXPIRES_IN_SECONDS;
    const grant: MediaUploadGrant = {
        memberId: input.memberId.trim(),
        objectKey: input.objectKey.trim(),
        contentType: input.contentType.trim().toLowerCase(),
        fileSize: input.fileSize,
        expiresAtMs: nowMs + Math.max(1, expiresInSeconds) * 1000,
    };

    grantsByObjectKey.set(grant.objectKey, grant);

    return grant;
}

export function readMediaUploadGrant(objectKey: string): MediaUploadGrant | undefined {
    const key = objectKey.trim();
    const nowMs = Date.now();
    purgeExpiredGrants(nowMs);

    const grant = grantsByObjectKey.get(key);

    if (!grant || grant.expiresAtMs <= nowMs) {
        grantsByObjectKey.delete(key);
        return undefined;
    }

    return grant;
}

// TEMP 저장에 성공하면 재사용을 막기 위해 제거한다.
export function consumeMediaUploadGrant(objectKey: string): MediaUploadGrant | undefined {
    const grant = readMediaUploadGrant(objectKey);

    if (!grant) {
        return undefined;
    }

    grantsByObjectKey.delete(grant.objectKey);

    return grant;
}

export function discardMediaUploadGrant(objectKey: string): void {
    grantsByObjectKey.delete(objectKey.trim());
}
