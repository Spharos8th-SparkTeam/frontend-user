import { SHOP_SANCTION_MOCK_LIST } from "@/features/sanction/mocks/SanctionMock";
import type { ShopSanction } from "@/features/sanction/model/Sanction";

export function getShopSanctionList(): ShopSanction[] {
    return [...SHOP_SANCTION_MOCK_LIST].sort(
        (left, right) =>
            new Date(right.restrictedAt).getTime() - new Date(left.restrictedAt).getTime(),
    );
}
