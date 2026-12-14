import type { ReactNode } from "react";
import { HeaderMain, type HeaderAccountActions } from "@/components/organisms/HeaderMain";
import type { SelectOption } from "@/components/atoms/Select";
import type { SearchSuggestion } from "@/components/molecules/SearchForm";

type HeaderProps = {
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
    accountActions: HeaderAccountActions;
    languageId: string;
    languageLabel: string;
    language: string;
    languageOptions: SelectOption[];
    onLanguageChange: (value: string) => void;
    closeLabel: string;
    categoryNav: ReactNode;
    mobileMenu?: ReactNode;
};

export function Header({ categoryNav, mobileMenu, ...main }: HeaderProps) {
    return (
        <header className="sticky top-0 z-40 max-w-full overflow-x-clip px-3 pt-3 sm:px-4 sm:pt-4">
            <div className="clay-panel mx-auto w-full min-w-0 max-w-7xl rounded-[28px] px-3 sm:px-6">
                <HeaderMain {...main} mobileMenu={mobileMenu} />
                {categoryNav}
            </div>
        </header>
    );
}
