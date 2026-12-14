"use client";

import { useMemo } from "react";
import { SanctionList } from "@/components/organisms/SanctionList";
import { ShopSanctionTemplate } from "@/components/templates/ShopSanctionTemplate";
import { getShopSanctionList } from "@/features/sanction/api/GetSanctionList";

export function ShopSanctionPage() {
    const items = useMemo(() => getShopSanctionList(), []);

    return (
        <ShopSanctionTemplate>
            <SanctionList items={items} emptyLabel="제재 내역이 없어요." />
        </ShopSanctionTemplate>
    );
}
