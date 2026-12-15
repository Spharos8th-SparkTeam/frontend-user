"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import type { ReactNode } from "react";

type StandaloneFrameProps = {
    children: ReactNode;
};

export function StandaloneFrame({ children }: StandaloneFrameProps) {
    const router = useRouter();
    const [canGoBack, setCanGoBack] = useState(false);

    useEffect(() => {
        setCanGoBack(window.history.length > 1);
    }, []);

    function leave() {
        if (window.history.length > 1) {
            router.back();
            return;
        }

        router.push("/");
    }

    return (
        <div className="flex min-h-dvh flex-col bg-background text-foreground">
            <div className="flex justify-end px-4 pt-4 sm:px-6 sm:pt-6">
                <button
                    type="button"
                    onClick={leave}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <X className="size-4" aria-hidden />
                    {canGoBack ? "돌아가기" : "닫기"}
                </button>
            </div>
            <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
                {children}
            </main>
        </div>
    );
}
