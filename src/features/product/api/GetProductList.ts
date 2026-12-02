"use server";

import {
    CATEGORY_FILTER_ALL,
    CATEGORY_SORT,
    CATEGORY_STATUS_OPEN,
    type CategorySort,
} from "@/features/product/api/GetCategoryProductList";
import {
    PRODUCT_LIST_PAGE_SIZE,
    getAllProductPage,
    getCategoryProductPage,
    getSearchProductPage,
    getTopProductCategories,
    type ProductCardPage,
    type ProductListQuery,
    type ProductListSort,
    type ProductListStatus,
} from "@/features/product/api/GetProductApi";
import { SALE_STATUS } from "@/features/product/model/Product";

export type ProductListFilterInput = {
    categoryUuid?: string;
    page: number;
    sort: CategorySort;
    country: string;
    status: string;
    minPrice?: number;
    maxPrice?: number;
};

export type ProductSearchFilterInput = ProductListFilterInput & {
    keyword: string;
    categoryLabel?: string;
};

function toApiSort(sort: CategorySort): ProductListSort {
    if (sort === CATEGORY_SORT.LIKES) {
        return "popular";
    }

    if (sort === CATEGORY_SORT.PRICE_ASC) {
        return "price_asc";
    }

    if (sort === CATEGORY_SORT.PRICE_DESC) {
        return "price_desc";
    }

    return "latest";
}

function toApiStatus(status: string): ProductListStatus {
    if (status === SALE_STATUS.ON_SALE) {
        return "on_sale";
    }

    if (status === SALE_STATUS.RESERVED) {
        return "reserved";
    }

    if (status === SALE_STATUS.SOLD) {
        return "sold";
    }

    // open(판매중+예약중)은 백엔드 단건 status에 없어 전체로 조회한다.
    if (status === CATEGORY_STATUS_OPEN || status === CATEGORY_FILTER_ALL) {
        return "all";
    }

    return "all";
}

function toProductListQuery(input: ProductListFilterInput): ProductListQuery {
    return {
        page: Math.max(1, input.page),
        sort: toApiSort(input.sort),
        country:
            input.country !== CATEGORY_FILTER_ALL && input.country.trim() !== ""
                ? input.country
                : undefined,
        status: toApiStatus(input.status),
        minPrice: input.minPrice,
        maxPrice: input.maxPrice,
    };
}

export async function loadProductListPage(
    input: ProductListFilterInput,
): Promise<ProductCardPage> {
    const query = toProductListQuery(input);

    if (input.categoryUuid) {
        return getCategoryProductPage(input.categoryUuid, query);
    }

    return getAllProductPage(query);
}

export async function loadProductSearchPage(
    input: ProductSearchFilterInput,
): Promise<ProductCardPage> {
    const keyword = input.keyword.trim();
    const compactLength = keyword.replace(/\s+/g, "").length;

    if (compactLength === 0) {
        return {
            content: [],
            page: 1,
            size: PRODUCT_LIST_PAGE_SIZE,
            totalElements: 0,
            totalPages: 0,
        };
    }

    if (compactLength > 50) {
        throw new Error("검색어는 공백 제외 50자 이하여야 합니다.");
    }

    const query = toProductListQuery(input);
    let categoryUuid = input.categoryUuid;

    if (!categoryUuid && input.categoryLabel && input.categoryLabel !== CATEGORY_FILTER_ALL) {
        const categories = await getTopProductCategories();
        const matched = categories.find((item) => item.label === input.categoryLabel);

        if (!matched) {
            throw new Error("선택한 카테고리를 찾을 수 없습니다.");
        }

        categoryUuid = matched.uuid;
    }

    return getSearchProductPage({
        ...query,
        keyword,
        categoryUuid,
    });
}
