"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/atoms/Avatar";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { NavLink } from "@/components/atoms/NavLink";
import type { SelectOption } from "@/components/atoms/Select";
import type { CategoryNavItem } from "@/components/organisms/CategoryNav";
import type { HeaderAccountActions } from "@/components/organisms/HeaderMain";
import { useUnreadNotificationCount } from "@/features/notification/model/NotificationInbox";
import { NOTIFICATION_INBOX_HREF } from "@/features/notification/model/Notification";

type MobileHeaderDrawerProps = {
    menuLabel: string;
    closeLabel: string;
    categoryLabel: string;
    categories: CategoryNavItem[];
    languageLabel: string;
    language: string;
    languageOptions: SelectOption[];
    onLanguageChange: (value: string) => void;
    accountActions: HeaderAccountActions;
};

const DRAWER_ROW_CLASS =
    "flex min-h-11 w-full items-center justify-between rounded-2xl bg-white/90 px-4 py-2.5 text-sm font-semibold text-clay-navy shadow-clay-sm clay-motion hover:shadow-clay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay-purple focus-visible:ring-offset-2";

function DrawerCount({ count }: { count: number }) {
    if (count <= 0) {
        return null;
    }

    return <Badge kind="count" count={count} />;
}

function DrawerActionRow({
    href,
    children,
    count = 0,
    onClick,
}: {
    href?: string;
    children: ReactNode;
    count?: number;
    onClick?: () => void;
}) {
    const content = (
        <>
            <span className="min-w-0 truncate">{children}</span>
            <DrawerCount count={count} />
        </>
    );

    if (href) {
        return (
            <NavLink href={href} className={DRAWER_ROW_CLASS}>
                {content}
            </NavLink>
        );
    }

    return (
        <button type="button" className={DRAWER_ROW_CLASS} onClick={onClick}>
            {content}
        </button>
    );
}

export function MobileHeaderDrawer({
    menuLabel,
    closeLabel,
    categoryLabel,
    categories,
    languageLabel,
    language,
    languageOptions,
    onLanguageChange,
    accountActions,
}: MobileHeaderDrawerProps) {
    const [open, setOpen] = useState(false);
    const panelId = useId();
    const titleId = useId();
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const triggerRef = useRef<HTMLDivElement>(null);
    const unreadNotificationCount = useUnreadNotificationCount();

    useEffect(() => {
        if (!open) {
            return;
        }

        const previousOverflow = document.body.style.overflow;
        const trigger = triggerRef.current;
        document.body.style.overflow = "hidden";
        closeButtonRef.current?.focus();

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setOpen(false);
            }
        }

        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener("keydown", handleKeyDown);
            trigger?.querySelector("button")?.focus();
        };
    }, [open]);

    useEffect(() => {
        const media = window.matchMedia("(min-width: 640px)");

        function closeOnDesktop() {
            if (media.matches) {
                setOpen(false);
            }
        }

        media.addEventListener("change", closeOnDesktop);

        return () => {
            media.removeEventListener("change", closeOnDesktop);
        };
    }, []);

    function closeDrawer() {
        setOpen(false);
    }

    // 헤더 overflow와 clay-panel blur가 fixed 패널을 가두지 않게 body로 올린다.
    const overlay =
        open && typeof document !== "undefined"
            ? createPortal(
                  <div className="fixed inset-0 z-50 sm:hidden">
                      <button
                          type="button"
                          className="absolute inset-0 bg-[#29264B]/40"
                          aria-label={closeLabel}
                          onClick={closeDrawer}
                      />
                      <aside
                          id={panelId}
                          role="dialog"
                          aria-modal="true"
                          aria-labelledby={titleId}
                          className="absolute inset-y-0 left-0 flex w-[min(20rem,86vw)] flex-col bg-[#FFF8F2] shadow-clay"
                      >
                          <div className="flex items-center justify-between gap-2 border-b border-clay-line px-4 py-3">
                              <p id={titleId} className="text-sm font-semibold text-clay-navy">
                                  {menuLabel}
                              </p>
                              <button
                                  ref={closeButtonRef}
                                  type="button"
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#29264B] hover:bg-white/80"
                                  aria-label={closeLabel}
                                  onClick={closeDrawer}
                              >
                                  <Icon name="close" />
                              </button>
                          </div>
                          <div
                              className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-4"
                              onClick={(event) => {
                                  if ((event.target as HTMLElement).closest("a")) {
                                      closeDrawer();
                                  }
                              }}
                          >
                              {accountActions.account === "guest" ? (
                                  <div className="flex flex-col gap-2">
                                      <DrawerActionRow href={accountActions.loginHref}>
                                          {accountActions.loginLabel}
                                      </DrawerActionRow>
                                      <DrawerActionRow href={accountActions.signupHref}>
                                          {accountActions.signupLabel}
                                      </DrawerActionRow>
                                  </div>
                              ) : (
                                  <div className="flex flex-col gap-2">
                                      <DrawerActionRow
                                          href={accountActions.menuItems[0]?.href ?? "/mypage"}
                                      >
                                          <span className="flex min-w-0 items-center gap-3">
                                              <Avatar
                                                  imageUrl={accountActions.userImageUrl}
                                                  fallbackImageUrl={
                                                      accountActions.userFallbackImageUrl
                                                  }
                                                  label="프로필"
                                              />
                                              <span className="min-w-0 truncate">프로필</span>
                                          </span>
                                      </DrawerActionRow>
                                      {accountActions.menuItems.map((item) => (
                                          <DrawerActionRow key={item.href} href={item.href}>
                                              {item.label}
                                          </DrawerActionRow>
                                      ))}
                                      <DrawerActionRow
                                          href={NOTIFICATION_INBOX_HREF}
                                          count={unreadNotificationCount}
                                      >
                                          {accountActions.notificationLabel}
                                      </DrawerActionRow>
                                      <DrawerActionRow
                                          href={accountActions.chatHref}
                                          count={accountActions.chatCount}
                                      >
                                          {accountActions.chatLabel}
                                      </DrawerActionRow>
                                      <Button href="/sell" className="min-h-11 w-full">
                                          상품 등록
                                      </Button>
                                  </div>
                              )}
                              <nav aria-label={categoryLabel} className="flex flex-col gap-2">
                                  <p className="text-xs font-semibold text-[#6B678A]">
                                      {categoryLabel}
                                  </p>
                                  {categories.map((category) => (
                                      <NavLink
                                          key={category.href}
                                          href={category.href}
                                          current={category.current}
                                          className={`flex min-h-11 items-center rounded-2xl px-4 py-2.5 text-sm font-semibold clay-motion focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay-purple focus-visible:ring-offset-2 ${
                                              category.current
                                                  ? "bg-clay-purple text-white shadow-clay-sm"
                                                  : "bg-white/90 text-clay-navy shadow-clay-sm hover:shadow-clay"
                                          }`}
                                      >
                                          {category.label}
                                      </NavLink>
                                  ))}
                              </nav>
                              <div className="flex flex-col gap-2">
                                  <p className="text-xs font-semibold text-[#6B678A]">
                                      {languageLabel}
                                  </p>
                                  <div
                                      className="grid grid-cols-2 gap-2"
                                      role="group"
                                      aria-label={languageLabel}
                                  >
                                      {languageOptions.map((option) => {
                                          const selected = option.value === language;

                                          return (
                                              <button
                                                  key={option.value}
                                                  type="button"
                                                  aria-pressed={selected}
                                                  className={`min-h-11 rounded-2xl px-3 py-2.5 text-sm font-semibold clay-motion focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay-purple focus-visible:ring-offset-2 ${
                                                      selected
                                                          ? "bg-clay-purple text-white shadow-clay-sm"
                                                          : "bg-white/90 text-clay-navy shadow-clay-sm hover:shadow-clay"
                                                  }`}
                                                  onClick={() => onLanguageChange(option.value)}
                                              >
                                                  {option.label}
                                              </button>
                                          );
                                      })}
                                  </div>
                              </div>
                              {accountActions.account === "member" ? (
                                  <Button
                                      variant="ghost"
                                      className="min-h-11 w-full"
                                      onClick={() => {
                                          closeDrawer();
                                          void accountActions.onLogout();
                                      }}
                                  >
                                      {accountActions.logoutLabel}
                                  </Button>
                              ) : null}
                          </div>
                      </aside>
                  </div>,
                  document.body,
              )
            : null;

    return (
        <div ref={triggerRef} className="sm:hidden">
            <Button
                variant="ghost"
                size="icon"
                ariaLabel={menuLabel}
                ariaExpanded={open}
                ariaControls={panelId}
                onClick={() => setOpen(true)}
            >
                <Icon name="menu" />
            </Button>
            {overlay}
        </div>
    );
}
