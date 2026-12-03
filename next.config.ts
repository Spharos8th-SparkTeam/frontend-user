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
];

// PRODUCT_MEDIA_BASE_URL 호스트를 next/image 허용 목록에 넣는다.
function readMediaBaseRemotePatterns(): ImageRemotePattern[] {
    const base = process.env.PRODUCT_MEDIA_BASE_URL?.trim();

    if (!base) {
        return [];
    }

    try {
        const url = new URL(base);

        if (!url.hostname || (url.protocol !== "http:" && url.protocol !== "https:")) {
            return [];
        }

        const protocol: "http" | "https" = url.protocol === "http:" ? "http" : "https";

        return [
            {
                protocol,
                hostname: url.hostname,
                ...(url.port ? { port: url.port } : {}),
                pathname: "/**",
            },
        ];
    } catch {
        return [];
    }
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
        remotePatterns: [...STATIC_IMAGE_REMOTE_PATTERNS, ...readMediaBaseRemotePatterns()],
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
