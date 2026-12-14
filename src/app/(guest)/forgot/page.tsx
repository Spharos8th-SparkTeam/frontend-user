import type { Metadata } from "next";
import { ForgotPasswordPage } from "@/components/pages/ForgotPasswordPage";

export const metadata: Metadata = {
    title: "비밀번호 찾기 · ReSpark",
};

export default function Page() {
    return <ForgotPasswordPage />;
}
