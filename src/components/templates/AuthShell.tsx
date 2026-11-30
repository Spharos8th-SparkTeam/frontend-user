import Link from "next/link";
import type { ReactNode } from "react";
import { AuthBrandPanel } from "@/components/organisms/AuthBrandPanel";

type AuthShellProps = {
    children: ReactNode;
};

export function AuthShell({ children }: AuthShellProps) {
    return (
        <div className="flex min-h-full flex-col bg-[#FFF9F4] text-[#1C1917]">
            <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
                <Link href="/" className="text-xl font-bold text-[#BA5847]">
                    ReSpark
                </Link>
                <Link href="/" className="text-sm font-medium text-[#6F675F] hover:text-[#BA5847]">
                    마켓으로 돌아가기 ↗
                </Link>
            </header>
            <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-5 pb-10 sm:px-8 lg:grid-cols-2 lg:gap-10 lg:pb-14">
                <div className="hidden lg:block">
                    <AuthBrandPanel />
                </div>
                <div className="flex flex-col justify-center">{children}</div>
            </main>
            <footer className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-6 text-xs text-[#8A7F74] sm:flex-row sm:items-center sm:justify-between sm:px-8">
                <p>© ReSpark. All rights reserved.</p>
                <nav className="flex flex-wrap gap-4">
                    <Link href="/terms" className="hover:text-[#BA5847]">
                        이용약관
                    </Link>
                    <Link href="/privacy" className="hover:text-[#BA5847]">
                        개인정보처리방침
                    </Link>
                    <Link href="/support" className="hover:text-[#BA5847]">
                        고객센터
                    </Link>
                </nav>
            </footer>
        </div>
    );
}
