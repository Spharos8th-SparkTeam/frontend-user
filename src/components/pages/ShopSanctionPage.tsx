"use client";

import { useMemo } from "react";
import { SanctionList } from "@/components/organisms/SanctionList";
import { ShopSanctionTemplate } from "@/components/templates/ShopSanctionTemplate";
import { getShopSanctionList } from "@/features/sanction/api/GetSanctionList";

export function ShopSanctionPage() {
    const items = useMemo(() => getShopSanctionList(), []);

    return (
        <ShopSanctionTemplate description="내 상점에 적용된 제한 내역을 확인할 수 있어요.">
            <SanctionList items={items} emptyLabel="제재 내역이 없어요." />
        </ShopSanctionTemplate>
    );
}
