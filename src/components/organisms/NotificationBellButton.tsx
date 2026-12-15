"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { IconButtonWithBadge } from "@/components/molecules/IconButtonWithBadge";
import { NotificationPanel } from "@/components/organisms/NotificationPanel";
import {
    useNotificationList,
    useUnreadNotificationCount,
} from "@/features/notification/model/NotificationInbox";

type NotificationBellButtonProps = {
    label: string;
};

const PANEL_MAX_WIDTH = 352;

function getPanelStyle(anchor: DOMRect): CSSProperties {
    const width = Math.min(window.innerWidth - 24, PANEL_MAX_WIDTH);
    const preferredLeft = anchor.right - width;
    const left = Math.min(Math.max(12, preferredLeft), window.innerWidth - width - 12);

    return {
        position: "fixed",
        top: anchor.bottom + 8,
        left,
        width,
        zIndex: 45,
    };
}

export function NotificationBellButton({ label }: NotificationBellButtonProps) {
    const [open, setOpen] = useState(false);
    const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
    const rootRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const items = useNotificationList();
    const unreadCount = useUnreadNotificationCount();

    useEffect(() => {
        if (!open) {
            return;
        }

        function handlePointerDown(event: MouseEvent) {
            const target = event.target as Node;

            if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) {
                return;
            }

            setOpen(false);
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
                onClick={() =>
                    setOpen((current) => {
                        if (!current && rootRef.current) {
                            setPanelStyle(getPanelStyle(rootRef.current.getBoundingClientRect()));
                        }

                        return !current;
                    })
                }
            />
            {open
                ? createPortal(
                      <NotificationPanel
                          items={items}
                          onClose={() => setOpen(false)}
                          panelRef={panelRef}
                          style={panelStyle}
                      />,
                      document.body,
                  )
                : null}
        </div>
    );
}
