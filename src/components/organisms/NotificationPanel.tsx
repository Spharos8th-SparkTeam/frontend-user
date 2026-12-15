"use client";

import { useId, type CSSProperties, type Ref } from "react";
import Link from "@/components/atoms/AppLink";
import { Button } from "@/components/atoms/Button";
import { NotificationList } from "@/components/organisms/NotificationList";
import {
    deleteNotification,
    markAllNotificationsRead,
    markNotificationRead,
} from "@/features/notification/model/NotificationInbox";
import {
    NOTIFICATION_INBOX_HREF,
    type NotificationItem,
} from "@/features/notification/model/Notification";

type NotificationPanelProps = {
    items: NotificationItem[];
    onClose: () => void;
    panelRef?: Ref<HTMLDivElement>;
    style?: CSSProperties;
};

export function NotificationPanel({ items, onClose, panelRef, style }: NotificationPanelProps) {
    const titleId = useId();

    return (
        <div
            ref={panelRef}
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            style={style}
            className="rounded-clay border border-clay-line bg-[#f4f1eb] p-3 shadow-clay"
        >
            <div className="mb-3 flex items-center justify-between gap-2">
                <p id={titleId} className="ml-2 text-sm font-semibold text-clay-navy">
                    알림
                </p>
                <div className="flex items-center gap-1">
                    <Button
                        type="button"
                        variant="ghost"
                        className="px-2 py-1 text-xs"
                        onClick={() => markAllNotificationsRead()}
                    >
                        모두 읽음
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        className="px-2 py-1 text-xs"
                        onClick={onClose}
                    >
                        닫기
                    </Button>
                </div>
            </div>
            <div className="max-h-80 overflow-y-auto">
                <NotificationList
                    items={items}
                    emptyLabel="받은 알림이 없어요."
                    dense
                    onOpen={(item) => {
                        if (!item.read) {
                            markNotificationRead(item.id);
                        }

                        onClose();
                    }}
                    onDelete={deleteNotification}
                />
            </div>
            <div className="mt-3 border-t border-clay-line pt-3 text-center">
                <Link
                    href={NOTIFICATION_INBOX_HREF}
                    className="text-sm font-semibold text-[#8c4a32] hover:underline"
                    onClick={onClose}
                >
                    알림함 보기
                </Link>
            </div>
        </div>
    );
}
