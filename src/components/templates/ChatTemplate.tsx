import type { ReactNode } from "react";
import { Heading } from "@/components/atoms/Heading";
import { Text } from "@/components/atoms/Text";

type ChatTemplateProps = {
    roomList: ReactNode;
    thread: ReactNode;
    roleToggle?: ReactNode;
};

export function ChatTemplate({ roomList, thread, roleToggle }: ChatTemplateProps) {
    return (
        <section className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 pt-8 pb-16">
            <header className="flex flex-col gap-2">
                <Text variant="eyebrow">CHAT</Text>
                <Heading level="h2">1:1 채팅</Heading>
                <p className="max-w-2xl text-sm leading-6 text-[#6B678A]">
                    상품 문의와 구매·결제·배송 안내가 한 대화방에 쌓여요. 메시지가 있는 방만
                    목록에 보여요.
                </p>
                {roleToggle}
            </header>
            <div className="grid h-[min(680px,calc(100vh-14rem))] grid-rows-[minmax(0,240px)_minmax(0,1fr)] gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:grid-rows-none lg:items-stretch">
                <div className="h-full min-h-0 overflow-hidden">{roomList}</div>
                <div className="h-full min-h-0 overflow-hidden">{thread}</div>
            </div>
        </section>
    );
}
