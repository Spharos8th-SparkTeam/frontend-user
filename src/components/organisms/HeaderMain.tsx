import { Button } from "@/components/atoms/Button";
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
};

export type MemberHeaderActions = {
    account: "member";
    sellHref: string;
    sellLabel: string;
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
}: HeaderMainProps) {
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

    return (
        <div>
            <div className="flex min-h-16 items-center gap-2 py-2">
                <div className="shrink-0">
                    <Logo />
                </div>
                <div className="hidden min-w-0 max-w-xl flex-1 xl:block">
                    <SearchForm id={desktopSearchId} {...searchFormProps} />
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-1">
                    {accountActions.account === "guest" ? (
                        <>
                            <Button
                                href={accountActions.loginHref}
                                variant="ghost"
                                className="whitespace-nowrap"
                            >
                                {accountActions.loginLabel}
                            </Button>
                            <Button
                                href={accountActions.signupHref}
                                className="mr-2 whitespace-nowrap"
                            >
                                {accountActions.signupLabel}
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button href={accountActions.sellHref} className="whitespace-nowrap">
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
                                className="whitespace-nowrap"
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
            <div className="pb-2 md:hidden">
                <SearchForm id={mobileSearchId} {...searchFormProps} />
            </div>
        </div>
    );
}
