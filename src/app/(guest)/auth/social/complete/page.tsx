import { Suspense } from "react";
import { GoogleSocialCompletePage } from "@/components/pages/GoogleSocialCompletePage";

export const instant = false;

export default function GoogleSocialCompleteRoute() {
    return (
        <Suspense
            fallback={
                <div className="mx-auto flex w-full max-w-xl flex-col gap-3 pt-16 text-center">
                    <p className="text-lg font-semibold text-[#1c1917]">Google 계정 연결 중</p>
                    <p className="text-sm text-[#6f6a63]">잠시만 기다려 주세요.</p>
                </div>
            }
        >
            <GoogleSocialCompletePage />
        </Suspense>
    );
}
