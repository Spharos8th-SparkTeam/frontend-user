export const NOTIFICATION_KIND = {
    CHAT: "chat",
    PRICE_DROP: "priceDrop",
} as const;

export type NotificationKind = (typeof NOTIFICATION_KIND)[keyof typeof NOTIFICATION_KIND];

export type NotificationItem = {
    id: string;
    kind: NotificationKind;
    title: string;
    message: string;
    createdAt: string;
    read: boolean;
    href?: string;
};

export const NOTIFICATION_INBOX_LIMIT = 50;
export const NOTIFICATION_INBOX_HREF = "/mypage/inbox";

export function getNotificationKindLabel(kind: NotificationKind): string {
    if (kind === NOTIFICATION_KIND.CHAT) {
        return "채팅";
    }

    return "가격 하락";
}
