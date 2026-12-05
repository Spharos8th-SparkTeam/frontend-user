"use client";

import { useEffect, useRef, useState } from "react";
import { IconButtonWithBadge } from "@/components/molecules/IconButtonWithBadge";
import { NotificationPanel } from "@/components/organisms/NotificationPanel";
import {
    useNotificationList,
    useUnreadNotificationCount,
} from "@/features/notification/model/NotificationInbox";

type NotificationBellButtonProps = {
    label: string;
};

export function NotificationBellButton({ label }: NotificationBellButtonProps) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const items = useNotificationList();
    const unreadCount = useUnreadNotificationCount();

    useEffect(() => {
        if (!open) {
            return;
        }

        function handlePointerDown(event: MouseEvent) {
            if (!rootRef.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setOpen(false);
            }
        }

        document.addEventListener("mousedown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("mousedown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    return (
        <div ref={rootRef} className="relative">
            <IconButtonWithBadge
                icon="bell"
                count={unreadCount}
                label={label}
                onClick={() => setOpen((current) => !current)}
            />
            {open ? (
                <NotificationPanel items={items} onClose={() => setOpen(false)} />
            ) : null}
        </div>
    );
}
