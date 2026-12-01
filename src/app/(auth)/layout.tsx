import type { ReactNode } from "react";
import { AuthShell } from "@/components/templates/AuthShell";

export default function AuthLayout({ children }: { children: ReactNode }) {
    return <AuthShell>{children}</AuthShell>;
}
