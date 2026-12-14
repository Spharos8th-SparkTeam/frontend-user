import type { Metadata } from "next";
import { PasswordChangePage } from "@/components/pages/PasswordChangePage";

export const metadata: Metadata = {
    title: "비밀번호 변경 · ReSpark",
};

export default function Page() {
    return <PasswordChangePage />;
}
