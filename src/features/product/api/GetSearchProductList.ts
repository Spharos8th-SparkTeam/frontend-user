import {
    getCategoryProductList,
    type CategoryProductQuery,
} from "@/features/product/api/GetCategoryProductList";
import type { Product } from "@/features/product/model/Product";

export const SEARCH_PAGE_SIZE = 25;

export function getSearchProductList(
    products: Product[],
    keyword: string,
    query: CategoryProductQuery,
): Product[] {
    const normalized = keyword.trim().toLowerCase();

    if (!normalized) {
        return [];
    }

    const matched = products.filter((product) => product.title.toLowerCase().includes(normalized));

    return getCategoryProductList(matched, query);
}
