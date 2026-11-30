import type { ReactNode } from "react";
import { ProductCategoryShell } from "@/components/templates/ProductCategoryShell";

export default function GuestLayout({ children }: { children: ReactNode }) {
    return <ProductCategoryShell>{children}</ProductCategoryShell>;
}
