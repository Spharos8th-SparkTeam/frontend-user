import { CATEGORY_LIST, SALE_STATUS, type SaleStatus } from "@/features/product/model/Product";

const PRODUCT_API_TIMEOUT_MS = 60_000;

const SALE_STATUS_BY_API = {
    ON_SALE: SALE_STATUS.ON_SALE,
    RESERVED: SALE_STATUS.RESERVED,
    SOLD: SALE_STATUS.SOLD,
} as const;

export type HomeProduct = {
    id: string;
    title: string;
    imageUrl: string;
    category: string;
    price: number;
    saleStatus: SaleStatus;
    likes: number;
};

export type ProductCategoryLink = {
    label: string;
    href: string;
};

function readProductApiUrl(): string {
    const url = process.env.PRODUCT_API_URL?.trim().replace(/\/$/, "");

    if (!url) {
        throw new Error("PRODUCT_API_URL이 없습니다.");
    }

    return url;
}

async function getProductApi(path: string): Promise<unknown> {
    let response: Response;

    try {
        response = await fetch(`${readProductApiUrl()}${path}`, {
            signal: AbortSignal.timeout(PRODUCT_API_TIMEOUT_MS),
        });
    } catch {
        throw new Error(`상품 서비스에 연결하지 못했습니다. ${path}`);
    }

    if (!response.ok) {
        const detail = await readErrorMessage(response);

        throw new Error(detail ?? `상품 서비스 응답 ${response.status}. ${path}`);
    }

    return response.json() as Promise<unknown>;
}

async function readErrorMessage(response: Response): Promise<string | undefined> {
    try {
        const body: unknown = await response.json();

        if (isRecord(body) && typeof body.message === "string" && body.message.trim() !== "") {
            return body.message;
        }
    } catch {
        return undefined;
    }

    return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function readNumber(value: unknown): number | undefined {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }

    if (typeof value === "string" && value.trim() !== "") {
        const parsed = Number(value);

        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }

    return undefined;
}

function toHomeProduct(value: unknown): HomeProduct {
    if (!isRecord(value)) {
        throw new Error("상품 목록 응답 형식이 다릅니다.");
    }

    const saleStatus = SALE_STATUS_BY_API[value.status as keyof typeof SALE_STATUS_BY_API];
    const price = readNumber(value.price);
    const likes = readNumber(value.wishCount);

    if (
        typeof value.productUuid !== "string" ||
        typeof value.title !== "string" ||
        typeof value.categoryName !== "string" ||
        !saleStatus ||
        price === undefined ||
        likes === undefined
    ) {
        throw new Error("상품 목록 응답 형식이 다릅니다.");
    }

    return {
        id: value.productUuid,
        title: value.title,
        imageUrl: resolveProductImageUrl(
            typeof value.thumbnailFileName === "string" ? value.thumbnailFileName : "",
        ),
        category: value.categoryName,
        price,
        saleStatus,
        likes,
    };
}

// 시드 썸네일이 상대 경로만 오면 Next/Image가 public에서 404를 내므로 절대 URL만 쓴다.
function resolveProductImageUrl(thumbnailFileName: string): string {
    const value = thumbnailFileName.trim();

    if (value.startsWith("http://") || value.startsWith("https://")) {
        return value;
    }

    return "";
}

function readHomeProducts(value: unknown): HomeProduct[] {
    if (!Array.isArray(value)) {
        throw new Error("상품 목록 응답 형식이 다릅니다.");
    }

    const products = value.map((item) => toHomeProduct(item));
    const uniqueProducts: HomeProduct[] = [];
    const seenIds = new Set<string>();

    // 인기/신규 API가 같은 productUuid를 여러 번 내려보내 React key 충돌이 난다.
    for (const product of products) {
        if (seenIds.has(product.id)) {
            continue;
        }

        seenIds.add(product.id);
        uniqueProducts.push(product);
    }

    return uniqueProducts;
}

export async function getMainPopularProducts(): Promise<HomeProduct[]> {
    return readHomeProducts(await getProductApi("/api/v1/products/main/popular"));
}

export async function getMainNewProducts(): Promise<HomeProduct[]> {
    return readHomeProducts(await getProductApi("/api/v1/products/main/new"));
}

export async function getTopProductCategories(): Promise<ProductCategoryLink[]> {
    const body = await getProductApi("/api/v1/products/categories");

    if (!Array.isArray(body)) {
        throw new Error("상품 카테고리 응답 형식이 다릅니다.");
    }

    return body.map((item) => {
        if (!isRecord(item) || typeof item.name !== "string" || item.name.trim() === "") {
            throw new Error("상품 카테고리 응답 형식이 다릅니다.");
        }

        const known = CATEGORY_LIST.find((category) => category.label === item.name);

        return {
            label: item.name,
            href: known ? `/c/${known.slug}` : `/c/${encodeURIComponent(item.name)}`,
        };
    });
}
