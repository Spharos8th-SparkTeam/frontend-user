import type { Metadata } from "next";
import { Noto_Sans_KR, Nunito } from "next/font/google";
import { MemberSessionProvider } from "@/features/auth/model/MemberSession";
import { ChatWebSocketSessionProvider } from "@/features/chat/model/ChatWebSocketSession";
import "./globals.css";

const notoSans = Noto_Sans_KR({
    variable: "--font-noto",
    subsets: ["latin"],
    weight: ["400", "500", "700"],
});

const nunito = Nunito({
    variable: "--font-nunito",
    subsets: ["latin"],
    weight: ["600", "700", "800"],
});

export const metadata: Metadata = {
    title: "ReSpark",
    description: "글로벌 완구 거래 플랫폼",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
    return (
        <html lang="ko" className={`${notoSans.variable} ${nunito.variable} h-full antialiased`}>
            <body className="relative flex min-h-full flex-col text-clay-navy">
                <div
                    aria-hidden
                    className="pointer-events-none fixed inset-0 -z-10"
                    style={{
                        backgroundColor: "#FFF8F2",
                        backgroundImage:
                            "linear-gradient(160deg, #FFE9DF 0%, #FFF4EE 22%, #FFF8F2 40%, #F7F2FF 62%, #FFF6F8 82%, #FFF8F2 100%)",
                    }}
                />
                <MemberSessionProvider>
                    <ChatWebSocketSessionProvider>{children}</ChatWebSocketSessionProvider>
                </MemberSessionProvider>
            </body>
        </html>
    );
}
