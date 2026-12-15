"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Logo } from "@/components/atoms/Logo";
import { IconButtonWithBadge } from "@/components/molecules/IconButtonWithBadge";
import { LanguageSelect } from "@/components/molecules/LanguageSelect";
import { SearchForm, type SearchSuggestion } from "@/components/molecules/SearchForm";
import { UserMenuButton } from "@/components/molecules/UserMenuButton";
import { NotificationBellButton } from "@/components/organisms/NotificationBellButton";
import type { SelectOption } from "@/components/atoms/Select";

type HeaderMainBaseProps = {
    searchLabel: string;
    searchValue: string;
    searchPlaceholder?: string;
    desktopSearchId: string;
    mobileSearchId: string;
    onSearchChange: (value: string) => void;
    onSearchSubmit: (value: string) => void;
    suggestions?: SearchSuggestion[];
    suggestionsOpen?: boolean;
    suggestionEmptyLabel?: string;
    onSelectSuggestion?: (id: string) => void;
    languageId: string;
    languageLabel: string;
    language: string;
    languageOptions: SelectOption[];
    onLanguageChange: (value: string) => void;
    closeLabel: string;
    mobileMenu?: ReactNode;
};

export type MemberHeaderActions = {
    account: "member";
    sellHref: string;
    sellLabel: string;
    registerProductLabel: string;
    notificationLabel: string;
    chatLabel: string;
    chatCount: number;
    chatHref: string;
    userName: string;
    userImageUrl?: string;
    userFallbackImageUrl?: string;
    onUserMenuClick?: () => void;
    logoutLabel: string;
    onLogout: () => void | Promise<void>;
};

export type GuestHeaderActions = {
    account: "guest";
    loginHref: string;
    loginLabel: string;
    signupHref: string;
    signupLabel: string;
};

export type HeaderAccountActions = MemberHeaderActions | GuestHeaderActions;

type HeaderMainProps = HeaderMainBaseProps & {
    accountActions: HeaderAccountActions;
};

export function HeaderMain({
    searchLabel,
    searchValue,
    searchPlaceholder,
    desktopSearchId,
    mobileSearchId,
    onSearchChange,
    onSearchSubmit,
    suggestions,
    suggestionsOpen,
    suggestionEmptyLabel,
    onSelectSuggestion,
    accountActions,
    languageId,
    languageLabel,
    language,
    languageOptions,
    onLanguageChange,
    closeLabel,
    mobileMenu,
}: HeaderMainProps) {
    const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
    const searchFormProps = {
        label: searchLabel,
        value: searchValue,
        placeholder: searchPlaceholder,
        onChange: onSearchChange,
        onSubmit: onSearchSubmit,
        suggestions,
        suggestionsOpen,
        emptyLabel: suggestionEmptyLabel,
        onSelectSuggestion,
    };

    useEffect(() => {
        if (!mobileSearchOpen) {
            return;
        }

        document.getElementById(mobileSearchId)?.focus();

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setMobileSearchOpen(false);
            }
        }

        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [mobileSearchOpen, mobileSearchId]);

    return (
        <div>
            {/* 모바일은 로고를 가운데 두고, 사이드 메뉴와 검색만 헤더에 둔다. */}
            <div className="sm:hidden">
                <div className="relative flex min-h-16 items-center py-2">
                    <div className="z-10">{mobileMenu}</div>
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="pointer-events-auto">
                            <Logo />
                        </div>
                    </div>
                    <Button
                        variant="ghost"
                        size="icon"
                        ariaLabel={searchLabel}
                        ariaExpanded={mobileSearchOpen}
                        className="z-10 ml-auto"
                        onClick={() => setMobileSearchOpen((current) => !current)}
                    >
                        <Icon name="search" />
                    </Button>
                </div>
                {mobileSearchOpen ? (
                    <div className="flex items-center gap-2 pb-3">
                        <div className="min-w-0 flex-1">
                            <SearchForm id={mobileSearchId} {...searchFormProps} />
                        </div>
                        <Button
                            variant="ghost"
                            className="shrink-0 px-3"
                            onClick={() => setMobileSearchOpen(false)}
                        >
                            {closeLabel}
                        </Button>
                    </div>
                ) : null}
            </div>
            <div className="hidden min-h-16 min-w-0 items-center gap-x-2 py-2 sm:flex">
                <div className="min-w-0 shrink-0">
                    <Logo />
                </div>
                <div className="min-w-48 max-w-xl flex-1">
                    <SearchForm id={desktopSearchId} {...searchFormProps} />
                </div>
                <div className="ml-auto flex shrink-0 items-center justify-end gap-1">
                    {accountActions.account === "guest" ? (
                        <>
                            <Button
                                href={accountActions.loginHref}
                                variant="ghost"
                                className="px-5 whitespace-nowrap"
                            >
                                {accountActions.loginLabel}
                            </Button>
                            <Button
                                href={accountActions.signupHref}
                                className="mr-2 px-5 whitespace-nowrap"
                            >
                                {accountActions.signupLabel}
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button
                                href={accountActions.sellHref}
                                className="px-5 whitespace-nowrap"
                            >
                                {accountActions.sellLabel}
                            </Button>
                            <NotificationBellButton label={accountActions.notificationLabel} />
                            <IconButtonWithBadge
                                icon="chat"
                                count={accountActions.chatCount}
                                label={accountActions.chatLabel}
                                href={accountActions.chatHref}
                            />
                            <UserMenuButton
                                name={accountActions.userName}
                                imageUrl={accountActions.userImageUrl}
                                fallbackImageUrl={accountActions.userFallbackImageUrl}
                                onClick={accountActions.onUserMenuClick}
                            />
                            <Button
                                variant="ghost"
                                className="px-5 whitespace-nowrap"
                                onClick={accountActions.onLogout}
                            >
                                {accountActions.logoutLabel}
                            </Button>
                        </>
                    )}
                    <LanguageSelect
                        id={languageId}
                        label={languageLabel}
                        value={language}
                        options={languageOptions}
                        onChange={onLanguageChange}
                    />
                </div>
            </div>
        </div>
    );
}
