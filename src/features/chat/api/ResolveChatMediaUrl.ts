// 채팅 첨부 표시 URL. 절대 경로는 그대로 두고, object key는 채팅 공개 베이스를 먼저 쓴다.
export function resolveChatMediaUrl(fileNameOrUrl: string): string {
    const value = fileNameOrUrl.trim();

    if (value === "") {
        return "";
    }

    if (value.startsWith("http://") || value.startsWith("https://")) {
        return value;
    }

    const path = value.startsWith("/") ? value : `/${value}`;
    const chatBase = process.env.CHAT_MEDIA_BASE_URL?.trim().replace(/\/$/, "");

    if (chatBase) {
        return `${chatBase}${path}`;
    }

    // 채팅 전용 베이스가 비었을 때만 상품 미디어 베이스를 쓴다.
    const productBase = process.env.PRODUCT_MEDIA_BASE_URL?.trim().replace(/\/$/, "");

    if (productBase) {
        return `${productBase}${path}`;
    }

    const bucket = process.env.S3_BUCKET_NAME?.trim();
    const region = process.env.AWS_REGION?.trim() || "ap-northeast-2";

    if (!bucket) {
        return "";
    }

    return `https://${bucket}.s3.${region}.amazonaws.com${path}`;
}
