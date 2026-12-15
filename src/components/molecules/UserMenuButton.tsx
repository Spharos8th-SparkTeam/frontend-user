"use client";

import {
    useEffect,
    useId,
    useRef,
    useState,
    type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import Link from "@/components/atoms/AppLink";
import { Avatar } from "@/components/atoms/Avatar";
import { Button } from "@/components/atoms/Button";

export type UserMenuLink = {
    href: string;
    label: string;
};

type UserMenuButtonProps = {
    imageUrl?: string;
    fallbackImageUrl?: string;
    items: UserMenuLink[];
    logoutLabel: string;
    onLogout: () => void | Promise<void>;
};

type MenuPosition = {
    top: number;
    right: number;
    maxHeight: number;
};

const MENU_WIDTH = 240;

const ITEM_CLASS =
    "flex w-full items-center px-3 py-2 text-left text-sm text-[#1a1a1a] outline-none hover:bg-[#f4f4f2] focus-visible:bg-[#f4f4f2] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1a1a1a]";

function readMenuPosition(root: HTMLElement): MenuPosition | null {
    const trigger = root.querySelector("button");

    if (!trigger) {
        return null;
    }

    const rect = trigger.getBoundingClientRect();
    const gutter = 8;
    let right = window.innerWidth - rect.right;

    if (window.innerWidth - right - MENU_WIDTH < gutter) {
        right = Math.max(gutter, window.innerWidth - MENU_WIDTH - gutter);
    }

    return {
        top: rect.bottom + 6,
        right,
        maxHeight: Math.max(160, window.innerHeight - rect.bottom - 16),
    };
}

function focusMenuItem(menu: HTMLElement, index: number) {
    const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'));

    items[index]?.focus();
}

export function UserMenuButton({
    imageUrl,
    fallbackImageUrl,
    items,
    logoutLabel,
    onLogout,
}: UserMenuButtonProps) {
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState<MenuPosition | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const menuId = useId();
    const menuLabel = "프로필";

    useEffect(() => {
        if (!open) {
            return;
        }

        function closeOnOutside(event: MouseEvent) {
            const target = event.target as Node;

            if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) {
                return;
            }

            setOpen(false);
        }

        function closeOnEscape(event: KeyboardEvent) {
            if (event.key !== "Escape") {
                return;
            }

            event.preventDefault();
            setOpen(false);
            rootRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
        }

        function syncPosition(event: Event) {
            if (
                menuRef.current &&
                event.target instanceof Node &&
                menuRef.current.contains(event.target)
            ) {
                return;
            }

            if (!rootRef.current) {
                return;
            }

            setPosition(readMenuPosition(rootRef.current));
        }

        document.addEventListener("mousedown", closeOnOutside);
        document.addEventListener("keydown", closeOnEscape);
        window.addEventListener("resize", syncPosition);
        window.addEventListener("scroll", syncPosition, true);

        return () => {
            document.removeEventListener("mousedown", closeOnOutside);
            document.removeEventListener("keydown", closeOnEscape);
            window.removeEventListener("resize", syncPosition);
            window.removeEventListener("scroll", syncPosition, true);
        };
    }, [open]);

    useEffect(() => {
        if (!open) {
            return;
        }

        const frame = window.requestAnimationFrame(() => {
            const menu = menuRef.current;

            if (!menu) {
                return;
            }

            focusMenuItem(menu, 0);
        });

        return () => window.cancelAnimationFrame(frame);
    }, [open]);

    function toggleMenu() {
        if (open) {
            setOpen(false);
            return;
        }

        if (rootRef.current) {
            setPosition(readMenuPosition(rootRef.current));
        }

        setOpen(true);
    }

    function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
        if (
            event.key !== "ArrowDown" &&
            event.key !== "ArrowUp" &&
            event.key !== "Home" &&
            event.key !== "End"
        ) {
            return;
        }

        const menu = event.currentTarget;
        const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'));

        if (items.length === 0) {
            return;
        }

        event.preventDefault();

        const currentIndex = items.indexOf(document.activeElement as HTMLElement);

        if (event.key === "Home") {
            focusMenuItem(menu, 0);
            return;
        }

        if (event.key === "End") {
            focusMenuItem(menu, items.length - 1);
            return;
        }

        const direction = event.key === "ArrowDown" ? 1 : -1;
        const nextIndex =
            currentIndex === -1
                ? direction === 1
                    ? 0
                    : items.length - 1
                : (currentIndex + direction + items.length) % items.length;

        focusMenuItem(menu, nextIndex);
    }

    const menu =
        open && position && typeof document !== "undefined"
            ? createPortal(
                  <div
                      ref={menuRef}
                      id={menuId}
                      role="menu"
                      aria-label={menuLabel}
                      onKeyDown={onMenuKeyDown}
                      className="fixed z-50 w-60 overflow-y-auto rounded-lg border border-[#e4e4e0] bg-white py-1 text-[#1a1a1a] shadow-md"
                      style={{
                          top: position.top,
                          right: position.right,
                          maxHeight: position.maxHeight,
                      }}
                  >
                      {items.map((item) => (
                          <Link
                              key={item.href}
                              href={item.href}
                              role="menuitem"
                              tabIndex={-1}
                              className={ITEM_CLASS}
                              onClick={() => setOpen(false)}
                          >
                              {item.label}
                          </Link>
                      ))}
                      <div role="separator" className="my-1 h-px bg-[#e4e4e0]" />
                      <button
                          type="button"
                          role="menuitem"
                          tabIndex={-1}
                          className={ITEM_CLASS}
                          onClick={() => {
                              setOpen(false);
                              void onLogout();
                          }}
                      >
                          {logoutLabel}
                      </button>
                  </div>,
                  document.body,
              )
            : null;

    return (
        <div ref={rootRef} className="relative shrink-0">
            <Button
                variant="ghost"
                size="nav"
                ariaLabel={menuLabel}
                expanded={open}
                controls={open ? menuId : undefined}
                popup="menu"
                onClick={toggleMenu}
                className="size-10 px-0"
            >
                <Avatar
                    size="md"
                    imageUrl={imageUrl}
                    fallbackImageUrl={fallbackImageUrl}
                    label="프로필"
                />
            </Button>
            {menu}
        </div>
    );
}
