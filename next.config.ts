import type { NextConfig } from "next";

type ImageRemotePattern = {
    protocol: "http" | "https";
    hostname: string;
    port?: string;
    pathname: string;
};

const STATIC_IMAGE_REMOTE_PATTERNS: ImageRemotePattern[] = [
    { protocol: "https", hostname: "images.goodsmile.info", pathname: "/**" },
    { protocol: "https", hostname: "assets.tcgdex.net", pathname: "/**" },
    { protocol: "https", hostname: "cdn.shopify.com", pathname: "/**" },
    { protocol: "https", hostname: "animate.godohosting.com", pathname: "/**" },
    { protocol: "https", hostname: "chiikawamarket.jp", pathname: "/**" },
    { protocol: "https", hostname: "images.brickset.com", pathname: "/**" },
    { protocol: "https", hostname: "images.ygoprodeck.com", pathname: "/**" },
    { protocol: "https", hostname: "upload.wikimedia.org", pathname: "/**" },
    // 상세 medias.mediaUrl이 S3 절대경로로 올 때 (virtual-hosted / 리전 버킷)
    { protocol: "https", hostname: "*.s3.*.amazonaws.com", pathname: "/**" },
    { protocol: "https", hostname: "*.s3.amazonaws.com", pathname: "/**" },
];

function toImageRemotePattern(base: string): ImageRemotePattern | undefined {
    try {
        const url = new URL(base);

        if (!url.hostname || (url.protocol !== "http:" && url.protocol !== "https:")) {
            return undefined;
        }

        const protocol: "http" | "https" = url.protocol === "http:" ? "http" : "https";

        return {
            protocol,
            hostname: url.hostname,
            ...(url.port ? { port: url.port } : {}),
            pathname: "/**",
        };
    } catch {
        return undefined;
    }
}

// PRODUCT_MEDIA_BASE_URL 호스트를 next/image 허용 목록에 넣는다.
function readMediaBaseRemotePatterns(): ImageRemotePattern[] {
    const base = process.env.PRODUCT_MEDIA_BASE_URL?.trim();

    if (!base) {
        return [];
    }

    const pattern = toImageRemotePattern(base);

    return pattern ? [pattern] : [];
}

// 업로드용 버킷과 상세 mediaUrl 호스트가 같도록 S3_BUCKET_NAME·AWS_REGION도 허용한다.
function readS3BucketRemotePatterns(): ImageRemotePattern[] {
    const bucket = process.env.S3_BUCKET_NAME?.trim();
    const region = process.env.AWS_REGION?.trim() || "ap-northeast-2";

    if (!bucket) {
        return [];
    }

    return [
        {
            protocol: "https",
            hostname: `${bucket}.s3.${region}.amazonaws.com`,
            pathname: "/**",
        },
        {
            protocol: "https",
            hostname: `s3.${region}.amazonaws.com`,
            pathname: `/${bucket}/**`,
        },
    ];
}

const nextConfig: NextConfig = {
    cacheComponents: true,
    partialPrefetching: true,
    logging: {
        fetches: {
            fullUrl: true,
        },
    },
    images: {
        remotePatterns: [
            ...STATIC_IMAGE_REMOTE_PATTERNS,
            ...readMediaBaseRemotePatterns(),
            ...readS3BucketRemotePatterns(),
        ],
    },
    turbopack: {
        rules: {
            "*.css": {
                loaders: ["@tailwindcss/turbopack"],
                as: "*.css",
            },
        },
    },
};

export default nextConfig;
