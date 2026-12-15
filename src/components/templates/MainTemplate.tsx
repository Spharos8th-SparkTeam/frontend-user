"use client";

import {
    createContext,
    Suspense,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { Footer } from "@/components/organisms/Footer";
import { Header } from "@/components/organisms/Header";
import { LoginRequiredDialog } from "@/components/organisms/LoginRequiredDialog";
import type { HeaderAccountActions } from "@/components/organisms/HeaderMain";
import { CategoryNav, type CategoryNavItem } from "@/components/organisms/CategoryNav";
import { MobileHeaderDrawer } from "@/components/organisms/MobileHeaderDrawer";
import { isMemberOnlyPath, shouldAutoRedirectMemberPath } from "@/features/auth/model/MemberPath";
import { useMemberSession } from "@/features/auth/model/MemberSession";
import { useUnreadChatCount } from "@/features/chat/api/GetChatList";
import { searchProductSuggestionList } from "@/features/product/api/GetHomeProductList";
import type { ProductCategoryLink } from "@/features/product/api/GetProductApi";
import { CATEGORY_ALL_SLUG, formatUsd } from "@/features/product/model/Product";
import { useMemberOwnProfile } from "@/features/mypage/model/MemberOwnProfile";
import {
    applyDocumentLang,
    LOCALE_LIST,
    translate,
    translateCategoryLabel,
    type LocaleId,
} from "@/shared/config/Locale";

const PageLocaleContext = createContext<LocaleId>("ko");

export function usePageLocale(): LocaleId {
    return useContext(PageLocaleContext);
}

type MainTemplateProps = {
    children: ReactNode;
    categories: ProductCategoryLink[];
    categoryMessage?: string;
};

function MemberAccessGate({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const { member } = useMemberSession();
    const memberOnly = isMemberOnlyPath(pathname);
    const autoRedirect = shouldAutoRedirectMemberPath(pathname);
    // 세션 복원 전에 비회원으로 단정하지 않는다.
    const [sessionReady, setSessionReady] = useState(false);

    useEffect(() => {
        setSessionReady(true);
    }, []);

    useEffect(() => {
        if (!sessionReady || !memberOnly || member || !autoRedirect) {
            return;
        }

        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }, [sessionReady, memberOnly, member, autoRedirect, pathname, router]);

    if (memberOnly && !member) {
        if (autoRedirect) {
            return null;
        }

        return (
            <LoginRequiredDialog
                message="로그인이 필요한 서비스입니다."
                cancelLabel="취소"
                confirmLabel="확인"
                onCancel={() => {
                    if (window.history.length > 1) {
                        router.back();
                        return;
                    }

                    router.push("/");
                }}
                onConfirm={() => {
                    router.push(`/login?next=${encodeURIComponent(pathname)}`);
                }}
            />
        );
    }

    return children;
}

function buildCategoryNavItems(
    pathname: string | undefined,
    categories: ProductCategoryLink[],
    locale: LocaleId,
): CategoryNavItem[] {
    return [
        {
            href: `/c/${CATEGORY_ALL_SLUG}`,
            label: translate(locale, "categoryAllProducts"),
            current: pathname === `/c/${CATEGORY_ALL_SLUG}`,
        },
        ...categories.map((category) => ({
            href: category.href,
            label: translateCategoryLabel(locale, category.slug || category.label),
            current: pathname === category.href,
        })),
    ];
}

function CategoryLinks({
    label,
    pathname,
    categories,
    locale,
}: {
    label: string;
    pathname?: string;
    categories: ProductCategoryLink[];
    locale: LocaleId;
}) {
    return (
        <CategoryNav
            label={label}
            categories={buildCategoryNavItems(pathname, categories, locale)}
        />
    );
}

function CurrentCategoryLinks({
    label,
    categories,
    locale,
}: {
    label: string;
    categories: ProductCategoryLink[];
    locale: LocaleId;
}) {
    const pathname = usePathname();

    return (
        <CategoryLinks label={label} pathname={pathname} categories={categories} locale={locale} />
    );
}

function CurrentMobileHeaderDrawer({
    menuLabel,
    closeLabel,
    categoryLabel,
    categories,
    locale,
    languageLabel,
    language,
    languageOptions,
    onLanguageChange,
    accountActions,
}: {
    menuLabel: string;
    closeLabel: string;
    categoryLabel: string;
    categories: ProductCategoryLink[];
    locale: LocaleId;
    languageLabel: string;
    language: string;
    languageOptions: { value: string; label: string }[];
    onLanguageChange: (value: string) => void;
    accountActions: HeaderAccountActions;
}) {
    const pathname = usePathname();

    return (
        <MobileHeaderDrawer
            menuLabel={menuLabel}
            closeLabel={closeLabel}
            categoryLabel={categoryLabel}
            categories={buildCategoryNavItems(pathname, categories, locale)}
            languageLabel={languageLabel}
            language={language}
            languageOptions={languageOptions}
            onLanguageChange={onLanguageChange}
            accountActions={accountActions}
        />
    );
}

export function MainTemplate({ children, categories, categoryMessage }: MainTemplateProps) {
    const router = useRouter();
    const { member, logout } = useMemberSession();
    const ownProfile = useMemberOwnProfile(member?.memberId);
    const unreadChatCount = useUnreadChatCount();
    const [locale, setLocale] = useState<LocaleId>("ko");
    const [query, setQuery] = useState("");
    const [suggestionsOpen, setSuggestionsOpen] = useState(false);

    // 헤더 언어와 <html lang>을 맞춰 브라우저가 문서 언어를 정확히 감지하게 한다.
    useEffect(() => {
        applyDocumentLang(locale);
    }, [locale]);

    const suggestions = useMemo(
        () =>
            searchProductSuggestionList(query).map((product) => ({
                id: product.id,
                title: product.title,
                priceLabel: formatUsd(product.price),
            })),
        [query],
    );

    function submitSearch(nextQuery: string) {
        const keyword = nextQuery.trim();

        if (!keyword) {
            return;
        }

        setSuggestionsOpen(false);
        router.push(`/search?q=${encodeURIComponent(keyword)}`);
    }

    function selectSuggestion(productId: string) {
        setSuggestionsOpen(false);
        router.push(`/products/${productId}`);
    }

    const accountActions: HeaderAccountActions = member
        ? {
              account: "member",
              sellHref: "/sell",
              sellLabel: translate(locale, "sell"),
              registerProductLabel: translate(locale, "registerProduct"),
              notificationLabel: translate(locale, "notification"),
              chatLabel: translate(locale, "chat"),
              chatCount: unreadChatCount,
              chatHref: "/chat",
              userName: ownProfile?.nickname || member.name,
              userImageUrl: ownProfile?.imageUrl,
              userFallbackImageUrl: member.imageUrl,
              onUserMenuClick: () => router.push("/mypage"),
              logoutLabel: translate(locale, "logout"),
              onLogout: async () => {
                  const result = await logout();

                  if (!result.ok) {
                      window.alert(
                          result.message || "로그아웃에 실패했습니다. 다시 시도해 주세요.",
                      );
                      return;
                  }

                  router.push("/");
              },
          }
        : {
              account: "guest",
              loginHref: "/login",
              loginLabel: translate(locale, "login"),
              signupHref: "/signup",
              signupLabel: translate(locale, "signup"),
          };

    return (
        <PageLocaleContext.Provider value={locale}>
            <div className="flex min-h-full min-w-0 max-w-full flex-col overflow-x-clip text-clay-navy">
                <Header
                    searchLabel={translate(locale, "search")}
                    searchValue={query}
                    searchPlaceholder={translate(locale, "searchPlaceholder")}
                    desktopSearchId="home-search-desktop"
                    mobileSearchId="home-search-mobile"
                    onSearchChange={(nextQuery) => {
                        setQuery(nextQuery);
                        setSuggestionsOpen(true);
                    }}
                    onSearchSubmit={submitSearch}
                    suggestions={suggestions}
                    suggestionsOpen={suggestionsOpen}
                    suggestionEmptyLabel={translate(locale, "empty")}
                    onSelectSuggestion={selectSuggestion}
                    accountActions={accountActions}
                    languageId="home-language"
                    languageLabel={translate(locale, "language")}
                    language={locale}
                    languageOptions={LOCALE_LIST.map((item) => ({
                        value: item.id,
                        label: item.label,
                    }))}
                    onLanguageChange={(value) => setLocale(value as LocaleId)}
                    closeLabel={translate(locale, "close")}
                    mobileMenu={
                        <Suspense
                            fallback={
                                <MobileHeaderDrawer
                                    menuLabel={translate(locale, "menu")}
                                    closeLabel={translate(locale, "close")}
                                    categoryLabel={translate(locale, "categoryNav")}
                                    categories={buildCategoryNavItems(
                                        undefined,
                                        categories,
                                        locale,
                                    )}
                                    languageLabel={translate(locale, "language")}
                                    language={locale}
                                    languageOptions={LOCALE_LIST.map((item) => ({
                                        value: item.id,
                                        label: item.label,
                                    }))}
                                    onLanguageChange={(value) => setLocale(value as LocaleId)}
                                    accountActions={accountActions}
                                />
                            }
                        >
                            <CurrentMobileHeaderDrawer
                                menuLabel={translate(locale, "menu")}
                                closeLabel={translate(locale, "close")}
                                categoryLabel={translate(locale, "categoryNav")}
                                categories={categories}
                                locale={locale}
                                languageLabel={translate(locale, "language")}
                                language={locale}
                                languageOptions={LOCALE_LIST.map((item) => ({
                                    value: item.id,
                                    label: item.label,
                                }))}
                                onLanguageChange={(value) => setLocale(value as LocaleId)}
                                accountActions={accountActions}
                            />
                        </Suspense>
                    }
                    categoryNav={
                        <>
                            {categoryMessage ? (
                                <p className="pt-3 text-sm text-[#6B678A]">{categoryMessage}</p>
                            ) : null}
                            {/* 모바일 카테고리는 사이드 메뉴에서 고르고, 데스크톱은 가로 칩을 유지한다. */}
                            <div className="hidden sm:block">
                                <Suspense
                                    fallback={
                                        <CategoryLinks
                                            label={translate(locale, "categoryNav")}
                                            categories={categories}
                                            locale={locale}
                                        />
                                    }
                                >
                                    <CurrentCategoryLinks
                                        label={translate(locale, "categoryNav")}
                                        categories={categories}
                                        locale={locale}
                                    />
                                </Suspense>
                            </div>
                        </>
                    }
                />
                <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-16 px-4 pb-20 sm:px-6">
                    <Suspense fallback={children}>
                        <MemberAccessGate>{children}</MemberAccessGate>
                    </Suspense>
                </main>
                <Footer
                    description={translate(locale, "footerTagline")}
                    groups={[
                        {
                            title: translate(locale, "categoryNav"),
                            links: categories.map((category) => ({
                                href: category.href,
                                label: translateCategoryLabel(
                                    locale,
                                    category.slug || category.label,
                                ),
                            })),
                        },
                        {
                            title: translate(locale, "guide"),
                            links: [
                                { href: "/legal/terms", label: translate(locale, "terms") },
                                { href: "/legal/privacy", label: translate(locale, "privacy") },
                                { href: "/legal/youth", label: translate(locale, "youth") },
                                // { href: "/membership", label: "Spark VIP" },
                                // { href: "/orders", label: translate(locale, "orders") },
                            ],
                        },
                    ]}
                    supportTitle={translate(locale, "help")}
                    supportLinks={[
                        { href: "/support", label: translate(locale, "help") },
                        { href: "/support/faqs", label: translate(locale, "supportFaq") },
                        {
                            href: "/support/notices",
                            label: translate(locale, "supportNotices"),
                        },
                        {
                            href: "/support/inquiries",
                            label: translate(locale, "supportInquiries"),
                        },
                        { href: "/support/events", label: translate(locale, "supportEvents") },
                    ]}
                    hours={translate(locale, "footerHours")}
                    email="help@spark.market"
                    companyLines={[translate(locale, "footerCompanyLine3")]}
                />
            </div>
        </PageLocaleContext.Provider>
    );
}
