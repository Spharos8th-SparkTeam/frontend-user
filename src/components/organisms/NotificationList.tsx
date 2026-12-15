"use client";

import Link from "@/components/atoms/AppLink";
import { Button } from "@/components/atoms/Button";
import { Text } from "@/components/atoms/Text";
import {
    getNotificationKindLabel,
    type NotificationItem,
} from "@/features/notification/model/Notification";

type NotificationListProps = {
    items: NotificationItem[];
    emptyLabel: string;
    dense?: boolean;
    onOpen?: (item: NotificationItem) => void;
    onDelete: (notificationId: string) => void;
};

function formatNotificationTime(createdAt: string): string {
    const created = new Date(createdAt);

    if (Number.isNaN(created.getTime())) {
        return "";
    }

    return created.toLocaleString("ko-KR", {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export function NotificationList({
    items,
    emptyLabel,
    dense = false,
    onOpen,
    onDelete,
}: NotificationListProps) {
    if (items.length === 0) {
        return (
            <div
                className={`rounded-2xl border border-dashed border-clay-line bg-white text-center text-sm text-[#6f6a63] ${
                    dense ? "px-4 py-8" : "px-5 py-10"
                }`}
            >
                <Text variant="caption" className="text-sm tracking-normal text-clay-muted">
                    {emptyLabel}
                </Text>
            </div>
        );
    }

    return (
        <ul className={dense ? "flex flex-col gap-2" : "flex flex-col gap-3"}>
            {items.map((item) => {
                const kindLabel = getNotificationKindLabel(item.kind);
                const timeLabel = formatNotificationTime(item.createdAt);
                const content = (
                    <>
                        <div className="flex flex-wrap items-center gap-2">
                            <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    item.read
                                        ? "bg-[#F3F0FA] text-[#6f6a63]"
                                        : "bg-[#EFE6FF] text-[#8c4a32]"
                                }`}
                            >
                                {item.read ? "읽음" : "안 읽음"} · {kindLabel}
                            </span>
                            {timeLabel ? (
                                <span className="text-[11px] text-[#6f6a63]">{timeLabel}</span>
                            ) : null}
                        </div>
                        <p className="mt-2 text-sm font-semibold text-clay-navy">{item.title}</p>
                        <p className="mt-1 text-sm leading-5 text-[#6f6a63]">{item.message}</p>
                    </>
                );

                return (
                    <li
                        key={item.id}
                        className={`rounded-2xl border border-clay-line bg-white shadow-clay-sm ${
                            dense ? "p-3" : "p-4"
                        } ${item.read ? "opacity-80" : ""}`}
                    >
                        <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1">
                                {item.href ? (
                                    <Link
                                        href={item.href}
                                        className="block"
                                        onClick={() => onOpen?.(item)}
                                    >
                                        {content}
                                    </Link>
                                ) : (
                                    <button
                                        type="button"
                                        className="block w-full text-left"
                                        onClick={() => onOpen?.(item)}
                                    >
                                        {content}
                                    </button>
                                )}
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                className="shrink-0 px-2 py-1 text-xs text-[#6f6a63]"
                                onClick={() => onDelete(item.id)}
                            >
                                삭제
                            </Button>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}
