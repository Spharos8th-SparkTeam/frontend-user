import type { ReactNode } from "react";
import { StandaloneFrame } from "@/components/templates/StandaloneFrame";

export default function GuestLayout({ children }: { children: ReactNode }) {
    return <StandaloneFrame>{children}</StandaloneFrame>;
}
