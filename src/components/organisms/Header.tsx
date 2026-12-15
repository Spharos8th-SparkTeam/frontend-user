import type { ReactNode } from "react";
import { HeaderMain, type HeaderAccountActions } from "@/components/organisms/HeaderMain";
import type { SelectOption } from "@/components/atoms/Select";
import type { SearchSuggestion } from "@/components/molecules/SearchForm";

type HeaderProps = {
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
    accountActions: HeaderAccountActions;
    languageId: string;
    languageLabel: string;
    language: string;
    languageOptions: SelectOption[];
    onLanguageChange: (value: string) => void;
    categoryNav: ReactNode;
    banner?: ReactNode;
};

export function Header({ categoryNav, banner, ...main }: HeaderProps) {
    return (
        <header>
            <div className="sticky top-0 z-40 border-b border-border bg-background">
                <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
                    <HeaderMain {...main} categoryNav={categoryNav} />
                </div>
            </div>
            {banner}
        </header>
    );
}
