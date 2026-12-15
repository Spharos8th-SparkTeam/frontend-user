"use client";

import NextLink, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

function LinkStatus() {
    const { pending } = useLinkStatus();

    return (
        <span data-pending={pending ? "true" : "false"} className="contents">
            {pending ? (
                <>
                    <span className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-foreground/15">
                        <span className="link-progress-bar block h-full w-1/3 bg-foreground" />
                    </span>
                    <span className="sr-only">페이지를 여는 중</span>
                </>
            ) : null}
        </span>
    );
}

export default function Link({ children, ...props }: ComponentProps<typeof NextLink>) {
    return (
        <NextLink {...props}>
            {children}
            <LinkStatus />
        </NextLink>
    );
}
