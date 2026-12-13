// 프로필 사진은 미리보기용 data URL과 S3 업로드용 Blob을 함께 만든다.
export const PROFILE_IMAGE_MAX_INPUT_BYTES = 2 * 1024 * 1024;
export const PROFILE_IMAGE_MAX_EDGE = 512;
export const PROFILE_IMAGE_JPEG_QUALITY = 0.75;
export const PROFILE_IMAGE_MAX_DATA_URL_LENGTH = 400_000;

const PROFILE_IMAGE_ACCEPT_TYPES = new Set(["image/png", "image/jpeg"]);

export type CompressedProfileImageAsset = {
    dataUrl: string;
    blob: Blob;
    contentType: "image/jpeg";
};

export function isAllowedProfileImageType(type: string): boolean {
    return PROFILE_IMAGE_ACCEPT_TYPES.has(type);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();

        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("사진을 읽지 못했습니다."));
        image.src = src;
    });
}

function readFileAsDataUrl(file: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
            if (typeof reader.result === "string") {
                resolve(reader.result);
                return;
            }

            reject(new Error("사진을 읽지 못했습니다."));
        };
        reader.onerror = () => reject(new Error("사진을 읽지 못했습니다."));
        reader.readAsDataURL(file);
    });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (!blob || blob.size <= 0) {
                    reject(new Error("사진을 처리하지 못했습니다. 다른 사진으로 다시 시도해 주세요."));
                    return;
                }

                resolve(blob);
            },
            "image/jpeg",
            PROFILE_IMAGE_JPEG_QUALITY,
        );
    });
}

// 긴 변을 PROFILE_IMAGE_MAX_EDGE 이하로 맞추고 JPEG로 압축한다.
export async function createCompressedProfileImageAsset(
    file: File,
): Promise<CompressedProfileImageAsset> {
    if (!isAllowedProfileImageType(file.type)) {
        throw new Error("png, jpg 파일만 첨부할 수 있어요.");
    }

    if (file.size > PROFILE_IMAGE_MAX_INPUT_BYTES) {
        throw new Error("사진 용량이 2MB를 넘어요. 더 작은 파일을 선택해 주세요.");
    }

    const sourceDataUrl = await readFileAsDataUrl(file);
    const image = await loadImageElement(sourceDataUrl);
    const longestEdge = Math.max(image.naturalWidth, image.naturalHeight);
    const scale =
        longestEdge > PROFILE_IMAGE_MAX_EDGE ? PROFILE_IMAGE_MAX_EDGE / longestEdge : 1;
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");

    if (!context) {
        throw new Error("사진을 처리하지 못했습니다. 다른 사진으로 다시 시도해 주세요.");
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    const blob = await canvasToJpegBlob(canvas);

    if (blob.size > PROFILE_IMAGE_MAX_INPUT_BYTES) {
        throw new Error(
            "사진이 너무 커서 저장할 수 없어요. 더 작은 사진을 선택하거나 해상도를 줄여 주세요.",
        );
    }

    const dataUrl = await readFileAsDataUrl(blob);

    if (dataUrl.length > PROFILE_IMAGE_MAX_DATA_URL_LENGTH) {
        throw new Error(
            "사진이 너무 커서 저장할 수 없어요. 더 작은 사진을 선택하거나 해상도를 줄여 주세요.",
        );
    }

    return {
        dataUrl,
        blob,
        contentType: "image/jpeg",
    };
}

export async function createCompressedProfileImage(file: File): Promise<string> {
    const asset = await createCompressedProfileImageAsset(file);

    return asset.dataUrl;
}
