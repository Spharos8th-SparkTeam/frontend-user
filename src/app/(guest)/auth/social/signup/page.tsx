import { Suspense } from "react";
import type { Metadata } from "next";
import { GoogleSocialSignupPage } from "@/components/pages/GoogleSocialSignupPage";
import { getSignupTerms, type SignupTerm } from "@/features/auth/api/SignUpApi";

export const metadata: Metadata = {
    title: "Google 회원가입 · ReSpark",
};

export default function Page() {
    return (
        <Suspense
            fallback={
                <div className="mx-auto flex w-full max-w-xl flex-col gap-3 pt-16 text-center">
                    <p className="text-lg font-semibold text-[#2F2A44]">Google 회원가입</p>
                    <p className="text-sm text-[#6B678A]">약관을 불러오는 중이에요.</p>
                </div>
            }
        >
            <GoogleSocialSignupRoute />
        </Suspense>
    );
}

async function GoogleSocialSignupRoute() {
    let terms: SignupTerm[] = [];
    let termsMessage: string | undefined;

    try {
        terms = await getSignupTerms();
    } catch (error) {
        termsMessage = error instanceof Error ? error.message : "약관을 불러오지 못했습니다.";
    }

    if (!termsMessage && terms.length === 0) {
        termsMessage = "시행 중인 약관이 없습니다.";
    }

    return <GoogleSocialSignupPage terms={terms} termsMessage={termsMessage} />;
}
