"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { completeGoogleAuth } from "@/features/auth/api/GoogleAuth";
import { withSearchParams } from "@/features/auth/model/MemberPath";
import { useMemberSession } from "@/features/auth/model/MemberSession";

export function GoogleSocialCompletePage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { loginWithProfile } = useMemberSession();
    const handled = useRef(false);
    const [message, setMessage] = useState("잠시만 기다려 주세요.");

    useEffect(() => {
        if (handled.current) {
            return;
        }

        handled.current = true;

        void (async () => {
            try {
                // Server Action에서 쿠키를 써야 하므로 페이지 RSC가 아니라 여기서 호출한다.
                const result = await completeGoogleAuth(searchParams.get("oauthRequestId"));

                if (result.ok) {
                    loginWithProfile({
                        email: result.member.email,
                        name: result.member.name,
                        memberId: result.member.memberId,
                    });
                    router.replace(result.next);
                    return;
                }

                setMessage(result.message);

                if (result.needsSocialSignup) {
                    router.replace(result.next);
                    return;
                }

                router.replace(
                    withSearchParams(result.next, {
                        socialError: result.message,
                        ...(result.signupCompleted ? { googleSignupDone: "1" } : {}),
                    }),
                );
            } catch (error) {
                const detail =
                    error instanceof Error
                        ? error.message
                        : "Google 계정 연결에 실패했어요. 다시 시도해 주세요.";

                setMessage(detail);
                router.replace(
                    withSearchParams("/login", {
                        socialError: detail,
                    }),
                );
            }
        })();
    }, [loginWithProfile, router, searchParams]);

    return (
        <div className="mx-auto flex w-full max-w-xl flex-col gap-3 pt-16 text-center">
            <p className="text-lg font-semibold text-[#2F2A44]">Google 계정 연결 중</p>
            <p className="text-sm text-[#6B678A]">{message}</p>
        </div>
    );
}
