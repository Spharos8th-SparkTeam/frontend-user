import type { ReactNode } from "react";
import { Button } from "@/components/atoms/Button";
import { Logo } from "@/components/atoms/Logo";
import { IconButtonWithBadge } from "@/components/molecules/IconButtonWithBadge";
import { LanguageSelect } from "@/components/molecules/LanguageSelect";
import { SearchForm, type SearchSuggestion } from "@/components/molecules/SearchForm";
import { UserMenuButton, type UserMenuLink } from "@/components/molecules/UserMenuButton";
import { NotificationBellButton } from "@/components/organisms/NotificationBellButton";
import type { SelectOption } from "@/components/atoms/Select";

type HeaderMainBaseProps = {
    searchLabel: string;
    searchActionLabel: string;
    searchValue: string;
    searchPlaceholder?: string;
    desktopSearchId: string;
    mobileSearchId: string;
    onSearchChange: (value: string) => void;
    onSearchSubmit: (value: string) => void;
    suggestions?: SearchSuggestion[];
    suggestionsOpen?: boolean;
    suggestionEmptyLabel?: string;
    recommendLabel: string;
    closeLabel: string;
    onSelectSuggestion?: (id: string) => void;
    languageId: string;
    languageLabel: string;
    language: string;
    languageOptions: SelectOption[];
    onLanguageChange: (value: string) => void;
};

export type MemberHeaderActions = {
    account: "member";
    notificationLabel: string;
    chatLabel: string;
    chatCount: number;
    chatHref: string;
    userImageUrl?: string;
    userFallbackImageUrl?: string;
    menuItems: UserMenuLink[];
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
    categoryNav?: ReactNode;
};

export function HeaderMain({
    searchLabel,
    searchActionLabel,
    searchValue,
    searchPlaceholder,
    desktopSearchId,
    onSearchChange,
    onSearchSubmit,
    suggestions,
    suggestionsOpen,
    suggestionEmptyLabel,
    recommendLabel,
    closeLabel,
    onSelectSuggestion,
    accountActions,
    languageId,
    languageLabel,
    language,
    languageOptions,
    onLanguageChange,
    categoryNav,
}: HeaderMainProps) {
    const searchFormProps = {
        label: searchLabel,
        actionLabel: searchActionLabel,
        value: searchValue,
        placeholder: searchPlaceholder,
        onChange: onSearchChange,
        onSubmit: onSearchSubmit,
        suggestions,
        suggestionsOpen,
        emptyLabel: suggestionEmptyLabel,
        recommendLabel,
        closeLabel,
        onSelectSuggestion,
        filters: categoryNav,
    };

    return (
        <div className="grid h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)_minmax(0,1fr)]">
            <div className="shrink-0 justify-self-start">
                <Logo />
            </div>
            <div className="flex min-w-0 justify-center">
                <div className="w-full max-w-md">
                    <SearchForm id={desktopSearchId} {...searchFormProps} />
                </div>
            </div>
            <div className="flex shrink-0 flex-nowrap items-center justify-self-end gap-1">
                {accountActions.account === "guest" ? (
                    <>
                        <Button href={accountActions.loginHref} size="nav" className="h-10 px-3">
                            {accountActions.loginLabel}
                        </Button>
                        <Button
                            href={accountActions.signupHref}
                            variant="secondary"
                            size="nav"
                            className="h-10 border-[#e4e4e0] bg-white px-3 text-[#1a1a1a]"
                        >
                            {accountActions.signupLabel}
                        </Button>
                    </>
                ) : (
                    <>
                        <NotificationBellButton label={accountActions.notificationLabel} />
                        <IconButtonWithBadge
                            icon="chat"
                            count={accountActions.chatCount}
                            label={accountActions.chatLabel}
                            href={accountActions.chatHref}
                        />
                        <UserMenuButton
                            imageUrl={accountActions.userImageUrl}
                            fallbackImageUrl={accountActions.userFallbackImageUrl}
                            items={accountActions.menuItems}
                            logoutLabel={accountActions.logoutLabel}
                            onLogout={accountActions.onLogout}
                        />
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
    );
}
