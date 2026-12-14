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
    uuid: string;
    label: string;
    slug: string;
    href: string;
};

export type ProductListSort = "latest" | "popular" | "price_asc" | "price_desc";

export type ProductListStatus = "all" | "on_sale" | "reserved" | "sold";

export type ProductListQuery = {
    page: number;
    sort: ProductListSort;
    country?: string;
    status?: ProductListStatus;
    minPrice?: number;
    maxPrice?: number;
};

export type ProductSearchQuery = ProductListQuery & {
    keyword: string;
    categoryUuid?: string;
};

export type ProductCardPage = {
    content: HomeProduct[];
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
};

/** 백엔드 목록 API 페이지 크기와 동일하다. */
export const PRODUCT_LIST_PAGE_SIZE = 25;
const PRODUCT_LIST_FETCH_PAGE_LIMIT = 40;
const PRODUCT_CARD_CACHE_TTL_MS = 60_000;
const productCardCache = new Map<string, { product: HomeProduct; cachedAt: number }>();

function readCachedProductCard(productId: string): HomeProduct | undefined {
    const cached = productCardCache.get(productId);

    if (!cached) {
        return undefined;
    }

    if (Date.now() - cached.cachedAt > PRODUCT_CARD_CACHE_TTL_MS) {
        productCardCache.delete(productId);
        return undefined;
    }

    return cached.product;
}

function writeCachedProductCard(product: HomeProduct) {
    productCardCache.set(product.id, {
        product,
        cachedAt: Date.now(),
    });
}

function readProductApiUrl(): string {
    const url = process.env.PRODUCT_API_URL?.trim().replace(/\/$/, "");

    if (!url) {
        throw new Error("PRODUCT_API_URL이 없습니다.");
    }

    return url;
}

async function getProductApi(path: string): Promise<unknown> {
    const response = await requestProductApi(path);

    if (!response.ok) {
        const detail = await readErrorMessage(response);

        throw new Error(detail ?? `상품 서비스 응답 ${response.status}. ${path}`);
    }

    return response.json() as Promise<unknown>;
}

async function requestProductApi(path: string): Promise<Response> {
    try {
        return await fetch(`${readProductApiUrl()}${path}`, {
            signal: AbortSignal.timeout(PRODUCT_API_TIMEOUT_MS),
            cache: "no-store",
        });
    } catch {
        throw new Error(`상품 서비스에 연결하지 못했습니다. ${path}`);
    }
}

// 백엔드 ProductDetailValidator는 UUID 길이 36만 검사한다.
const PRODUCT_UUID_LENGTH = 36;

function isProductUuidCandidate(value: string): boolean {
    return value.length === PRODUCT_UUID_LENGTH;
}

// GET /api/v1/products/{productUuid}. 없거나 잘못된 ID는 undefined(notFound).
export async function fetchProductDetailBody(
    productUuid: string,
): Promise<unknown | undefined> {
    const trimmed = productUuid.trim();

    if (trimmed === "" || !isProductUuidCandidate(trimmed)) {
        return undefined;
    }

    const path = `/api/v1/products/${encodeURIComponent(trimmed)}`;
    const response = await requestProductApi(path);

    // 잘못된 UUID(400)와 없는 상품(404)은 상세 없음으로 처리한다.
    if (response.status === 404 || response.status === 400) {
        return undefined;
    }

    if (!response.ok) {
        const detail = await readErrorMessage(response);

        throw new Error(detail ?? `상품 서비스 응답 ${response.status}. ${path}`);
    }

    return response.json() as Promise<unknown>;
}

export type UserShopKind = "sell" | "sold";

export type UserShopProductPage = {
    content: HomeProduct[];
    size: number;
    hasNext: boolean;
    nextCursor?: string;
};

export type UserShopRequestErrorReason = "invalid_kind" | "invalid_cursor" | "request_failed";

export class UserShopRequestError extends Error {
    readonly reason: UserShopRequestErrorReason;

    constructor(message: string, reason: UserShopRequestErrorReason) {
        super(message);
        this.name = "UserShopRequestError";
        this.reason = reason;
    }
}

/** 백엔드 유저 상점 API 페이지 크기와 동일하다. */
export const USER_SHOP_PAGE_SIZE = 25;

const EMPTY_USER_SHOP_PAGE: UserShopProductPage = {
    content: [],
    size: USER_SHOP_PAGE_SIZE,
    hasNext: false,
};

export function readUserShopKind(value: unknown): UserShopKind | undefined {
    if (value === "sell" || value === "sold") {
        return value;
    }

    return undefined;
}

// GET /api/v1/products/{userUuid}/sell|sold. cursor 없으면 첫 페이지.
export async function fetchUserShopProductPage(
    userUuid: string,
    kind: UserShopKind,
    cursor?: string,
): Promise<UserShopProductPage> {
    const safeKind = readUserShopKind(kind);

    if (!safeKind) {
        throw new UserShopRequestError(
            "지원하지 않는 상점 상품 목록입니다.",
            "invalid_kind",
        );
    }

    const trimmed = userUuid.trim();

    if (trimmed === "" || !isProductUuidCandidate(trimmed)) {
        return EMPTY_USER_SHOP_PAGE;
    }

    const params = new URLSearchParams();
    const trimmedCursor = cursor?.trim();

    if (trimmedCursor) {
        params.set("cursor", trimmedCursor);
    }

    const qs = params.toString();
    const path = `/api/v1/products/${encodeURIComponent(trimmed)}/${safeKind}${
        qs ? `?${qs}` : ""
    }`;
    const response = await requestProductApi(path);

    if (response.status === 400 || response.status === 404) {
        // 커서 이어 읽기 실패는 목록 끝과 구분한다.
        if (trimmedCursor) {
            const detail = await readErrorMessage(response);

            throw new UserShopRequestError(
                detail ?? "유효하지 않은 커서입니다. 목록을 처음부터 다시 불러와 주세요.",
                "invalid_cursor",
            );
        }

        // 첫 페이지의 잘못된 유저 UUID 등은 빈 목록으로 본다.
        return EMPTY_USER_SHOP_PAGE;
    }

    if (!response.ok) {
        const detail = await readErrorMessage(response);

        throw new UserShopRequestError(
            detail ?? `상품 서비스 응답 ${response.status}. ${path}`,
            "request_failed",
        );
    }

    const body: unknown = await response.json();

    if (!isRecord(body) || !Array.isArray(body.content)) {
        throw new UserShopRequestError(
            "상점 상품 목록 응답 형식이 다릅니다.",
            "request_failed",
        );
    }

    const size = readNumber(body.size) ?? USER_SHOP_PAGE_SIZE;
    const hasNext = body.hasNext === true;
    const nextCursor =
        typeof body.nextCursor === "string" && body.nextCursor.trim() !== ""
            ? body.nextCursor.trim()
            : undefined;
    const content = body.content.map((item) => toHomeProduct(item));

    return {
        content,
        size: Math.max(0, Math.floor(size)),
        hasNext,
        nextCursor: hasNext ? nextCursor : undefined,
    };
}

export function resolveProductMediaUrl(fileName: string): string {
    return resolveProductImageUrl(fileName);
}

export function readProductSaleStatus(status: unknown): SaleStatus | undefined {
    return SALE_STATUS_BY_API[status as keyof typeof SALE_STATUS_BY_API];
}

export function readProductNumber(value: unknown): number | undefined {
    return readNumber(value);
}

export function isProductApiRecord(value: unknown): value is Record<string, unknown> {
    return isRecord(value);
}

function buildProductListQuery(query: ProductListQuery): string {
    const params = new URLSearchParams();
    params.set("page", String(Math.max(1, query.page)));
    params.set("sort", query.sort);
    params.set("status", query.status ?? "all");

    if (query.country && query.country.trim() !== "") {
        params.set("country", query.country.trim());
    }

    if (query.minPrice !== undefined) {
        params.set("minPrice", String(query.minPrice));
    }

    if (query.maxPrice !== undefined) {
        params.set("maxPrice", String(query.maxPrice));
    }

    return params.toString();
}

function buildProductSearchQuery(query: ProductSearchQuery): string {
    const params = new URLSearchParams(buildProductListQuery(query));
    params.set("keyword", query.keyword.trim());

    if (query.categoryUuid && query.categoryUuid.trim() !== "") {
        params.set("categoryUuid", query.categoryUuid.trim());
    }

    return params.toString();
}

type RawProductCardPage = {
    content: unknown[];
    totalPages: number;
};

function readRawProductCardPage(value: unknown): RawProductCardPage {
    if (!isRecord(value) || !Array.isArray(value.content)) {
        throw new Error("상품 목록 응답 형식이 다릅니다.");
    }

    const totalPages = readNumber(value.totalPages);

    if (totalPages === undefined) {
        throw new Error("상품 목록 응답 형식이 다릅니다.");
    }

    return {
        content: value.content,
        totalPages: Math.max(0, Math.floor(totalPages)),
    };
}

function appendUniqueProducts(target: Map<string, HomeProduct>, items: unknown[]) {
    for (const item of items) {
        const product = toHomeProduct(item);

        if (!target.has(product.id)) {
            target.set(product.id, product);
        }
    }
}

function collectMatchingProductCards(
    found: Map<string, HomeProduct>,
    needed: Set<string>,
    items: unknown[],
) {
    for (const item of items) {
        try {
            const product = toHomeProduct(item);

            if (needed.has(product.id) && !found.has(product.id)) {
                found.set(product.id, product);
            }
        } catch {
            // 목록 한 건이 깨져도 채팅 카드 보강은 계속한다.
        }
    }
}

function toClientProductCardPage(products: HomeProduct[], page: number): ProductCardPage {
    const totalElements = products.length;
    const totalPages =
        totalElements === 0 ? 0 : Math.ceil(totalElements / PRODUCT_LIST_PAGE_SIZE);
    const safePage = totalPages === 0 ? 1 : Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * PRODUCT_LIST_PAGE_SIZE;

    return {
        content: products.slice(start, start + PRODUCT_LIST_PAGE_SIZE),
        page: safePage,
        size: PRODUCT_LIST_PAGE_SIZE,
        totalElements,
        totalPages,
    };
}

// 목록 API가 조인 중복으로 같은 productUuid를 여러 번 주므로, 전 페이지를 모아 unique 후 다시 자른다.
async function getUniqueProductCardPage(
    buildPath: (page: number) => string,
    displayPage: number,
): Promise<ProductCardPage> {
    const uniqueProducts = new Map<string, HomeProduct>();
    const first = readRawProductCardPage(await getProductApi(buildPath(1)));
    appendUniqueProducts(uniqueProducts, first.content);

    const apiTotalPages = Math.min(
        Math.max(first.totalPages, 1),
        PRODUCT_LIST_FETCH_PAGE_LIMIT,
    );

    for (let page = 2; page <= apiTotalPages; page += 1) {
        const next = readRawProductCardPage(await getProductApi(buildPath(page)));
        appendUniqueProducts(uniqueProducts, next.content);
    }

    return toClientProductCardPage([...uniqueProducts.values()], displayPage);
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

// ProductCardResponseDto 썸네일. mediaUrl 우선, 없으면 fileName / 구 thumbnailFileName.
function readProductCardImageUrl(value: Record<string, unknown>): string {
    const fileType =
        typeof value.fileType === "string" ? value.fileType.trim().toUpperCase() : "";

    // 카드 썸네일은 IMAGE만 쓴다. VIDEO면 표시 URL을 비운다.
    if (fileType === "VIDEO") {
        return "";
    }

    const mediaUrl = typeof value.mediaUrl === "string" ? value.mediaUrl.trim() : "";

    if (mediaUrl !== "") {
        return resolveProductImageUrl(mediaUrl);
    }

    const fileName = typeof value.fileName === "string" ? value.fileName.trim() : "";

    if (fileName !== "") {
        return resolveProductImageUrl(fileName);
    }

    // 구 목록 응답 호환
    const legacyThumbnail =
        typeof value.thumbnailFileName === "string" ? value.thumbnailFileName.trim() : "";

    return resolveProductImageUrl(legacyThumbnail);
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
        imageUrl: readProductCardImageUrl(value),
        category: value.categoryName,
        price,
        saleStatus,
        likes,
    };
}

// 절대 URL은 그대로 쓴다. 상대 경로·S3 object key는 PRODUCT_MEDIA_BASE_URL 또는 버킷 공개 URL로 만든다.
function resolveProductImageUrl(thumbnailFileName: string): string {
    const value = thumbnailFileName.trim();

    if (value === "") {
        return "";
    }

    if (value.startsWith("http://") || value.startsWith("https://")) {
        return value;
    }

    const base = process.env.PRODUCT_MEDIA_BASE_URL?.trim().replace(/\/$/, "");
    const path = value.startsWith("/") ? value : `/${value}`;

    if (base) {
        return `${base}${path}`;
    }

    // mediaUrl이 상대/키만 오고 PRODUCT_MEDIA_BASE_URL이 비었을 때 업로드 버킷으로 폴백한다.
    const bucket = process.env.S3_BUCKET_NAME?.trim();
    const region = process.env.AWS_REGION?.trim() || "ap-northeast-2";

    if (!bucket) {
        return "";
    }

    return `https://${bucket}.s3.${region}.amazonaws.com${path}`;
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
        if (
            !isRecord(item) ||
            typeof item.name !== "string" ||
            item.name.trim() === "" ||
            typeof item.categoryUuid !== "string" ||
            item.categoryUuid.trim() === ""
        ) {
            throw new Error("상품 카테고리 응답 형식이 다릅니다.");
        }

        const known = CATEGORY_LIST.find((category) => category.label === item.name);
        const slug = known?.slug ?? encodeURIComponent(item.name);

        return {
            uuid: item.categoryUuid,
            label: item.name,
            slug,
            href: `/c/${slug}`,
        };
    });
}

function readDetailCardImageUrl(value: Record<string, unknown>): string {
    const medias = Array.isArray(value.medias) ? value.medias : [];
    const images = medias
        .filter((item): item is Record<string, unknown> => isRecord(item))
        .sort((left, right) => {
            const leftOrder = typeof left.sortOrder === "number" ? left.sortOrder : 0;
            const rightOrder = typeof right.sortOrder === "number" ? right.sortOrder : 0;

            return leftOrder - rightOrder;
        });

    for (const media of images) {
        const fileType =
            typeof media.fileType === "string" ? media.fileType.trim().toUpperCase() : "";

        if (fileType === "VIDEO") {
            continue;
        }

        const mediaUrl = typeof media.mediaUrl === "string" ? media.mediaUrl.trim() : "";

        if (mediaUrl !== "") {
            return resolveProductImageUrl(mediaUrl);
        }

        const fileName = typeof media.fileName === "string" ? media.fileName.trim() : "";

        if (fileName !== "") {
            return resolveProductImageUrl(fileName);
        }
    }

    return readProductCardImageUrl(value);
}

function toHomeProductFromDetail(value: unknown): HomeProduct | undefined {
    if (!isRecord(value)) {
        return undefined;
    }

    const saleStatus = readProductSaleStatus(value.status);
    const price = readNumber(value.price);
    const likes = readNumber(value.wishCount) ?? 0;
    const category =
        typeof value.topCategoryName === "string" && value.topCategoryName.trim() !== ""
            ? value.topCategoryName.trim()
            : typeof value.categoryName === "string"
              ? value.categoryName.trim()
              : "";

    if (typeof value.productUuid !== "string" || typeof value.title !== "string" || !saleStatus) {
        return undefined;
    }

    if (price === undefined) {
        return undefined;
    }

    return {
        id: value.productUuid,
        title: value.title,
        imageUrl: readDetailCardImageUrl(value),
        category: category || "기타",
        price,
        saleStatus,
        likes,
    };
}

// 채팅 카드용. 상세 GET은 조회수를 올리므로 캐시와 목록 첫 페이지만 본다.
export async function findProductCardsByIds(
    productIds: string[],
): Promise<Map<string, HomeProduct>> {
    const needed = new Set(
        productIds
            .map((productId) => productId.trim())
            .filter((productId) => isProductUuidCandidate(productId)),
    );
    const found = new Map<string, HomeProduct>();

    if (needed.size === 0) {
        return found;
    }

    for (const productId of needed) {
        const cached = readCachedProductCard(productId);

        if (cached) {
            found.set(productId, cached);
        }
    }

    if (found.size === needed.size) {
        return found;
    }

    try {
        const first = readRawProductCardPage(
            await getProductApi(
                `/api/v1/products/categories/all?${buildProductListQuery({
                    page: 1,
                    sort: "latest",
                    status: "all",
                })}`,
            ),
        );
        collectMatchingProductCards(found, needed, first.content);
    } catch {
        return found;
    }

    for (const product of found.values()) {
        writeCachedProductCard(product);
    }

    return found;
}

// 주문·결제 카드용. 목록에 없으면 ID로 상세를 한 번만 읽고, 없으면 거래 스냅샷을 쓴다.
export async function findProductCardById(productId: string): Promise<HomeProduct | undefined> {
    const trimmed = productId.trim();

    if (!isProductUuidCandidate(trimmed)) {
        return undefined;
    }

    const listed = await findProductCardsByIds([trimmed]);
    const cachedOrListed = listed.get(trimmed);

    if (cachedOrListed) {
        return cachedOrListed;
    }

    try {
        const body = await fetchProductDetailBody(trimmed);
        const product = body === undefined ? undefined : toHomeProductFromDetail(body);

        if (!product) {
            return undefined;
        }

        writeCachedProductCard(product);
        return product;
    } catch {
        return undefined;
    }
}

export async function getAllProductPage(query: ProductListQuery): Promise<ProductCardPage> {
    return getUniqueProductCardPage((page) => {
        const qs = buildProductListQuery({ ...query, page });

        return `/api/v1/products/categories/all?${qs}`;
    }, query.page);
}

export async function getCategoryProductPage(
    categoryUuid: string,
    query: ProductListQuery,
): Promise<ProductCardPage> {
    return getUniqueProductCardPage((page) => {
        const qs = buildProductListQuery({ ...query, page });

        return `/api/v1/products/categories/${encodeURIComponent(categoryUuid)}?${qs}`;
    }, query.page);
}

export async function getSearchProductPage(query: ProductSearchQuery): Promise<ProductCardPage> {
    const keyword = query.keyword.trim();

    if (keyword === "") {
        return {
            content: [],
            page: 1,
            size: PRODUCT_LIST_PAGE_SIZE,
            totalElements: 0,
            totalPages: 0,
        };
    }

    return getUniqueProductCardPage((page) => {
        const qs = buildProductSearchQuery({ ...query, keyword, page });

        return `/api/v1/products?${qs}`;
    }, query.page);
}
