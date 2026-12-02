import type { Metadata } from "next";
import { ProfileEditPage } from "@/components/pages/ProfileEditPage";

export const metadata: Metadata = {
    title: "회원 정보 수정 · ReSpark",
};

export default function Page() {
    return <ProfileEditPage />;
}
