import { Suspense } from "react";
import type { Metadata } from "next";
import { SignUpPage } from "@/components/pages/SignUpPage";
import { getSignupTerms, type SignupTerm } from "@/features/auth/api/SignUpApi";

export const metadata: Metadata = {
    title: "회원가입 · ReSpark",
};

export default function Page() {
    return (
        <Suspense fallback={<p className="text-sm text-[#6F675F]">약관을 불러오는 중</p>}>
            <SignUpRoute />
        </Suspense>
    );
}

async function SignUpRoute() {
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

    return <SignUpPage terms={terms} termsMessage={termsMessage} />;
}
