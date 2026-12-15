import type { ReactNode } from "react";
import { Logo } from "@/components/atoms/Logo";
import Link from "@/components/atoms/AppLink";

type AuthShellProps = {
    children: ReactNode;
};

export function AuthShell({ children }: AuthShellProps) {
    return (
        <div className="flex min-h-full flex-col text-clay-navy">
            <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
                <Logo />
                <Link
                    href="/"
                    className="text-sm font-medium text-clay-muted hover:text-[#8c4a32]"
                >
                    메인으로 돌아가기 ↗
                </Link>
            </header>
            <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 pb-10 sm:px-6 lg:pb-14">
                <div className="clay-panel w-full max-w-md rounded-clay p-6 sm:p-8">{children}</div>
            </main>
            <footer className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-clay-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <p>© ReSpark. All rights reserved.</p>
                <nav className="flex flex-wrap gap-4">
                    <Link href="/terms" className="hover:text-[#8c4a32]">
                        이용약관
                    </Link>
                    <Link href="/privacy" className="hover:text-[#8c4a32]">
                        개인정보처리방침
                    </Link>
                    <Link href="/support" className="hover:text-[#8c4a32]">
                        고객센터
                    </Link>
                </nav>
            </footer>
        </div>
    );
}
