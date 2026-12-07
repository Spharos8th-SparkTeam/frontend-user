"use client";

import { Button } from "@/components/atoms/Button";
import { NotificationList } from "@/components/organisms/NotificationList";
import { NotificationInboxTemplate } from "@/components/templates/NotificationInboxTemplate";
import { NOTIFICATION_INBOX_LIMIT } from "@/features/notification/model/Notification";
import {
    deleteAllNotifications,
    deleteNotification,
    markAllNotificationsRead,
    markNotificationRead,
    useNotificationList,
} from "@/features/notification/model/NotificationInbox";

export function NotificationInboxPage() {
    const items = useNotificationList();

    return (
        <NotificationInboxTemplate
            description={`받은 알림을 모아 봐요. 최신 ${NOTIFICATION_INBOX_LIMIT}개만 남아요.`}
            actions={
                <>
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => markAllNotificationsRead()}
                    >
                        모두 읽음
                    </Button>
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => deleteAllNotifications()}
                    >
                        전체 삭제
                    </Button>
                </>
            }
        >
            <NotificationList
                items={items}
                emptyLabel="받은 알림이 없어요."
                onOpen={(item) => {
                    if (!item.read) {
                        markNotificationRead(item.id);
                    }
                }}
                onDelete={deleteNotification}
            />
        </NotificationInboxTemplate>
    );
}
