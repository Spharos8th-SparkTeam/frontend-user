import { getChatHref } from "@/features/chat/model/Chat";
import {
    NOTIFICATION_KIND,
    type NotificationItem,
} from "@/features/notification/model/Notification";

export const NOTIFICATION_MOCK_LIST: NotificationItem[] = [
    {
        id: "noti-chat-1",
        kind: NOTIFICATION_KIND.CHAT,
        title: "채팅",
        message: "카드서랍님의 채팅 메시지가 도착했습니다.",
        createdAt: "2026-05-04T10:20:00.000Z",
        read: false,
        href: getChatHref("room-hinata"),
    },
    {
        id: "noti-price-1",
        kind: NOTIFICATION_KIND.PRICE_DROP,
        title: "가격 하락",
        message: "찜한 상품 가격이 내려갔어요.",
        createdAt: "2026-05-03T15:10:00.000Z",
        read: false,
        href: "/products/hq-hinata-nendo",
    },
    {
        id: "noti-chat-2",
        kind: NOTIFICATION_KIND.CHAT,
        title: "채팅",
        message: "레고창고님의 채팅 메시지가 도착했습니다.",
        createdAt: "2026-05-02T09:00:00.000Z",
        read: true,
        href: getChatHref("room-pokemon"),
    },
];
