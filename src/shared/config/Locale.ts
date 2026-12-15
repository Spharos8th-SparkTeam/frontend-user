export const LOCALE_LIST = [
    { id: "ko", label: "한국어" },
    { id: "en", label: "English" },
    { id: "zh", label: "中文" },
    { id: "ja", label: "日本語" },
] as const;

export type LocaleId = (typeof LOCALE_LIST)[number]["id"];

// <html lang>용 BCP 47. 브라우저 언어 감지·번역 제안에 쓴다.
const DOCUMENT_LANG_BY_LOCALE: Record<LocaleId, string> = {
    ko: "ko",
    en: "en",
    zh: "zh-CN",
    ja: "ja",
};

export function toDocumentLang(locale: LocaleId): string {
    return DOCUMENT_LANG_BY_LOCALE[locale];
}

type MessageKey =
    | "banner"
    | "roleGroup"
    | "roleBuyer"
    | "roleSeller"
    | "search"
    | "searchAction"
    | "searchPlaceholder"
    | "searchRecommend"
    | "close"
    | "empty"
    | "sell"
    | "registerProduct"
    | "login"
    | "signup"
    | "logout"
    | "notification"
    | "chat"
    | "language"
    | "menu"
    | "viewAll"
    | "popularTitle"
    | "popularLede"
    | "newTitle"
    | "newLede"
    | "emptyProducts"
    | "heroEyebrow"
    | "heroTitle"
    | "heroBody"
    | "orders"
    | "wishOn"
    | "wishOff"
    | "statusOnSale"
    | "statusReserved"
    | "statusSold"
    | "footerTagline"
    | "footerHours"
    | "footerCompanyLine3"
    | "categoryNav"
    | "categoryAll"
    | "categoryAllProducts"
    | "categoryFigure"
    | "categoryTcg"
    | "categoryLego"
    | "categoryArtToy"
    | "categoryDoll"
    | "categoryFidget"
    | "prohibited"
    | "guide"
    | "terms"
    | "privacy"
    | "youth"
    | "help"
    | "supportFaq"
    | "supportNotices"
    | "supportInquiries"
    | "supportEvents"
    | "myPageTitle"
    | "myPageGuestDescription"
    | "myPageEditProfile"
    | "myPageStatWish"
    | "myPageStatBuy"
    | "myPageStatSell"
    | "myPageTrade"
    | "myPageInfo"
    | "myPageTradeHub"
    | "myPageSettings"
    | "myPageMyShop"
    | "myPageMyShopDesc"
    | "myPagePurchaseHistory"
    | "myPagePurchaseHistoryDesc"
    | "myPageSaleHistory"
    | "myPageSaleHistoryDesc"
    | "myPageFavorites"
    | "myPageFavoritesDesc"
    | "myPageReceivedReviews"
    | "myPageReceivedReviewsDesc"
    | "myPageChat"
    | "myPageChatDesc"
    | "myPageMemberInfo"
    | "myPageMemberInfoDesc"
    | "myPageAddresses"
    | "myPageAddressesDesc"
    | "myPageAccounts"
    | "myPageAccountsDesc"
    | "myPageNotificationSettings"
    | "myPageNotificationSettingsDesc"
    | "myPageInbox"
    | "myPageInboxDesc"
    | "myPagePassword"
    | "myPagePasswordDesc"
    | "myPageSanctions"
    | "myPageSanctionsDesc"
    | "myPageMembership"
    | "myPageMembershipDesc"
    | "myPageWithdraw"
    | "myPageWithdrawDesc";

const MESSAGE_MAP: Record<LocaleId, Record<MessageKey, string>> = {
    ko: {
        banner: "🛠️ 현재 프론트엔드 와이어프레임(더미 데이터 및 롤 시뮬레이션) 단계입니다",
        roleGroup: "거래 롤",
        roleBuyer: "구매자",
        roleSeller: "판매자",
        search: "상품 검색",
        searchAction: "검색",
        searchPlaceholder: "상품명을 검색해보세요",
        searchRecommend: "추천 검색어",
        close: "닫기",
        empty: "찾는 매물이 없어요.",
        sell: "판매하기",
        registerProduct: "상품등록하기",
        login: "로그인",
        signup: "회원가입",
        logout: "로그아웃",
        notification: "알림",
        chat: "채팅",
        language: "언어",
        menu: "메뉴",
        viewAll: "전체보기",
        popularTitle: "인기상품",
        popularLede: "찜이 많은 순이고, 같으면 조회수가 높은 순이에요.",
        newTitle: "신상품",
        newLede: "등록일이 최근인 순이에요.",
        emptyProducts: "보여줄 상품이 없어요.",
        heroEyebrow: "PREMIUM C2C",
        heroTitle: "좋아하는 것을, Spark.",
        heroBody: "당신의 취향이 머무는 곳.",
        orders: "구매/판매 내역",
        wishOn: "찜하기",
        wishOff: "찜 해제",
        statusOnSale: "판매중",
        statusReserved: "예약중",
        statusSold: "판매완료",
        footerTagline: "취향과 수집품이 머무는 프리미엄 C2C.",
        footerHours: "평일 10:00–18:00",
        // 실제 사업자 고지가 확정되기 전에는 더미 등록번호를 두지 않는다.
        footerCompanyLine3: "© 2026 ReSpark. 수집의 설렘을 환하게.",
        categoryNav: "카테고리",
        categoryAll: "전체",
        categoryAllProducts: "전체 상품",
        categoryFigure: "피규어/프라모델",
        categoryTcg: "TCG",
        categoryLego: "레고",
        categoryArtToy: "아트토이",
        categoryDoll: "인형",
        categoryFidget: "스퀴시/피젯토이",
        prohibited: "금지 품목",
        guide: "안내",
        terms: "이용약관",
        privacy: "개인정보처리방침",
        youth: "청소년보호정책",
        help: "고객센터",
        supportFaq: "FAQ",
        supportNotices: "공지사항",
        supportInquiries: "문의하기",
        supportEvents: "이벤트",
        myPageTitle: "마이페이지",
        myPageGuestDescription: "로그인하면 거래와 설정이 이 계정에 모여요.",
        myPageEditProfile: "회원 정보 수정",
        myPageStatWish: "찜",
        myPageStatBuy: "구매",
        myPageStatSell: "판매",
        myPageTrade: "거래",
        myPageInfo: "내 정보",
        myPageTradeHub: "내 거래 정보",
        myPageSettings: "설정",
        myPageMyShop: "내 상점",
        myPageMyShopDesc: "판매중·완료 상품과 리뷰",
        myPagePurchaseHistory: "구매 내역",
        myPagePurchaseHistoryDesc: "결제, 배송, 구매확정",
        myPageSaleHistory: "판매 내역",
        myPageSaleHistoryDesc: "배송, 거래완료",
        myPageFavorites: "찜한 상품",
        myPageFavoritesDesc: "관심 매물",
        myPageReceivedReviews: "받은 리뷰",
        myPageReceivedReviewsDesc: "내가 받은 후기",
        myPageChat: "1:1 채팅",
        myPageChatDesc: "거래 대화",
        myPageMemberInfo: "회원 정보",
        myPageMemberInfoDesc: "닉네임과 사진",
        myPageAddresses: "배송지 관리",
        myPageAddressesDesc: "받는 주소",
        myPageAccounts: "계좌 관리",
        myPageAccountsDesc: "정산 계좌",
        myPageNotificationSettings: "알림 수신 설정",
        myPageNotificationSettingsDesc: "채팅·가격 하락",
        myPageInbox: "알림함",
        myPageInboxDesc: "받은 알림",
        myPagePassword: "비밀번호",
        myPagePasswordDesc: "인증 후 변경",
        myPageSanctions: "제재 내역",
        myPageSanctionsDesc: "상점 제한",
        myPageMembership: "멤버십",
        myPageMembershipDesc: "Spark VIP",
        myPageWithdraw: "회원 탈퇴",
        myPageWithdrawDesc: "계정 삭제",
    },
    en: {
        banner: "🛠️ Frontend wireframe stage (dummy data and role simulation)",
        roleGroup: "Trade role",
        roleBuyer: "Buyer",
        roleSeller: "Seller",
        search: "Search products",
        searchAction: "Search",
        searchPlaceholder: "Search by product name",
        searchRecommend: "Suggested searches",
        close: "Close",
        empty: "No matching listings found.",
        sell: "Sell",
        registerProduct: "List item",
        login: "Log in",
        signup: "Sign up",
        logout: "Log out",
        notification: "Notifications",
        chat: "Chat",
        language: "Language",
        menu: "Menu",
        viewAll: "View all",
        popularTitle: "Popular",
        popularLede: "Sorted by favorites, then by views.",
        newTitle: "New arrivals",
        newLede: "Sorted by most recently listed.",
        emptyProducts: "No products to show.",
        heroEyebrow: "PREMIUM C2C",
        heroTitle: "What you love, Spark.",
        heroBody: "A place for your taste.",
        orders: "Orders",
        wishOn: "Favorite",
        wishOff: "Unfavorite",
        statusOnSale: "On sale",
        statusReserved: "Reserved",
        statusSold: "Sold",
        footerTagline: "A premium C2C home for taste and collectibles.",
        footerHours: "Weekdays 10:00–18:00",
        footerCompanyLine3: "© 2026 ReSpark. Keep the thrill of collecting bright.",
        categoryNav: "Categories",
        categoryAll: "All",
        categoryAllProducts: "All products",
        categoryFigure: "Figures / plastic models",
        categoryTcg: "TCG",
        categoryLego: "LEGO",
        categoryArtToy: "Art toys",
        categoryDoll: "Dolls",
        categoryFidget: "Squishy / fidget toys",
        prohibited: "Prohibited items",
        guide: "Guide",
        terms: "Terms of use",
        privacy: "Privacy policy",
        youth: "Youth protection policy",
        help: "Help center",
        supportFaq: "FAQ",
        supportNotices: "Notices",
        supportInquiries: "Contact us",
        supportEvents: "Events",
        myPageTitle: "My page",
        myPageGuestDescription: "Sign in to keep trading and settings under this account.",
        myPageEditProfile: "Edit profile",
        myPageStatWish: "Favorites",
        myPageStatBuy: "Bought",
        myPageStatSell: "Sold",
        myPageTrade: "Trading",
        myPageInfo: "My info",
        myPageTradeHub: "My trades",
        myPageSettings: "Settings",
        myPageMyShop: "My shop",
        myPageMyShopDesc: "Listings on sale, sold items, and reviews",
        myPagePurchaseHistory: "Purchase history",
        myPagePurchaseHistoryDesc: "Payment, shipping, confirm purchase",
        myPageSaleHistory: "Sales history",
        myPageSaleHistoryDesc: "Shipping and completed deals",
        myPageFavorites: "Favorites",
        myPageFavoritesDesc: "Saved listings",
        myPageReceivedReviews: "Reviews received",
        myPageReceivedReviewsDesc: "Feedback you received",
        myPageChat: "1:1 chat",
        myPageChatDesc: "Deal conversations",
        myPageMemberInfo: "Profile",
        myPageMemberInfoDesc: "Nickname and photo",
        myPageAddresses: "Shipping addresses",
        myPageAddressesDesc: "Delivery destinations",
        myPageAccounts: "Bank accounts",
        myPageAccountsDesc: "Settlement accounts",
        myPageNotificationSettings: "Notification settings",
        myPageNotificationSettingsDesc: "Chat and price drops",
        myPageInbox: "Inbox",
        myPageInboxDesc: "Received notifications",
        myPagePassword: "Password",
        myPagePasswordDesc: "Change after verification",
        myPageSanctions: "Sanctions",
        myPageSanctionsDesc: "Shop restrictions",
        myPageMembership: "Membership",
        myPageMembershipDesc: "Spark VIP",
        myPageWithdraw: "Delete account",
        myPageWithdrawDesc: "Close this account",
    },
    zh: {
        banner: "🛠️ 当前为前端线框阶段（虚拟数据与角色模拟）",
        roleGroup: "交易角色",
        roleBuyer: "买家",
        roleSeller: "卖家",
        search: "搜索商品",
        searchAction: "搜索",
        searchPlaceholder: "请输入商品名称搜索",
        searchRecommend: "推荐搜索",
        close: "关闭",
        empty: "没有找到相关商品。",
        sell: "出售",
        registerProduct: "发布商品",
        login: "登录",
        signup: "注册",
        logout: "退出登录",
        notification: "通知",
        chat: "聊天",
        language: "语言",
        menu: "菜单",
        viewAll: "查看全部",
        popularTitle: "热门商品",
        popularLede: "按收藏数排序，相同时按浏览量排序。",
        newTitle: "新品",
        newLede: "按最新上架时间排序。",
        emptyProducts: "暂无商品可展示。",
        heroEyebrow: "PREMIUM C2C",
        heroTitle: "喜欢的，Spark。",
        heroBody: "品味停留的地方。",
        orders: "购买/出售记录",
        wishOn: "收藏",
        wishOff: "取消收藏",
        statusOnSale: "在售",
        statusReserved: "已预订",
        statusSold: "已售出",
        footerTagline: "品味与收藏品停留的高级 C2C。",
        footerHours: "工作日 10:00–18:00",
        footerCompanyLine3: "© 2026 ReSpark. 让收藏的心动更明亮。",
        categoryNav: "分类",
        categoryAll: "全部",
        categoryAllProducts: "全部商品",
        categoryFigure: "手办/拼装模型",
        categoryTcg: "TCG",
        categoryLego: "乐高",
        categoryArtToy: "艺术玩具",
        categoryDoll: "玩偶",
        categoryFidget: "捏捏乐/解压玩具",
        prohibited: "禁售物品",
        guide: "指南",
        terms: "使用条款",
        privacy: "隐私政策",
        youth: "青少年保护政策",
        help: "客服中心",
        supportFaq: "常见问题",
        supportNotices: "公告",
        supportInquiries: "联系我们",
        supportEvents: "活动",
        myPageTitle: "我的页面",
        myPageGuestDescription: "登录后，交易与设置会汇总到此账号。",
        myPageEditProfile: "编辑会员信息",
        myPageStatWish: "收藏",
        myPageStatBuy: "购买",
        myPageStatSell: "出售",
        myPageTrade: "交易",
        myPageInfo: "我的信息",
        myPageTradeHub: "我的交易",
        myPageSettings: "设置",
        myPageMyShop: "我的店铺",
        myPageMyShopDesc: "在售、已售商品与评价",
        myPagePurchaseHistory: "购买记录",
        myPagePurchaseHistoryDesc: "支付、配送、确认购买",
        myPageSaleHistory: "出售记录",
        myPageSaleHistoryDesc: "配送与交易完成",
        myPageFavorites: "收藏商品",
        myPageFavoritesDesc: "感兴趣的商品",
        myPageReceivedReviews: "收到的评价",
        myPageReceivedReviewsDesc: "我收到的反馈",
        myPageChat: "一对一聊天",
        myPageChatDesc: "交易对话",
        myPageMemberInfo: "会员信息",
        myPageMemberInfoDesc: "昵称与头像",
        myPageAddresses: "收货地址",
        myPageAddressesDesc: "收货地点",
        myPageAccounts: "账户管理",
        myPageAccountsDesc: "结算账户",
        myPageNotificationSettings: "通知设置",
        myPageNotificationSettingsDesc: "聊天与降价",
        myPageInbox: "通知箱",
        myPageInboxDesc: "收到的通知",
        myPagePassword: "密码",
        myPagePasswordDesc: "验证后修改",
        myPageSanctions: "处罚记录",
        myPageSanctionsDesc: "店铺限制",
        myPageMembership: "会员",
        myPageMembershipDesc: "Spark VIP",
        myPageWithdraw: "注销账号",
        myPageWithdrawDesc: "删除账号",
    },
    ja: {
        banner: "🛠️ 現在はフロントエンドのワイヤーフレーム段階です（ダミーデータ／ロールシミュレーション）",
        roleGroup: "取引ロール",
        roleBuyer: "購入者",
        roleSeller: "出品者",
        search: "商品検索",
        searchAction: "検索",
        searchPlaceholder: "商品名で検索してください",
        searchRecommend: "おすすめ検索",
        close: "閉じる",
        empty: "該当する出品がありません。",
        sell: "出品する",
        registerProduct: "商品を登録する",
        login: "ログイン",
        signup: "会員登録",
        logout: "ログアウト",
        notification: "お知らせ",
        chat: "チャット",
        language: "言語",
        menu: "メニュー",
        viewAll: "すべて見る",
        popularTitle: "人気商品",
        popularLede: "お気に入り数順、同数なら閲覧数順です。",
        newTitle: "新着商品",
        newLede: "登録日が新しい順です。",
        emptyProducts: "表示できる商品がありません。",
        heroEyebrow: "PREMIUM C2C",
        heroTitle: "好きなものを、Spark。",
        heroBody: "あなたの好みがとどまる場所。",
        orders: "購入／出品履歴",
        wishOn: "お気に入り",
        wishOff: "お気に入り解除",
        statusOnSale: "販売中",
        statusReserved: "予約中",
        statusSold: "売却済み",
        footerTagline: "趣味とコレクションが集うプレミアム C2C。",
        footerHours: "平日 10:00–18:00",
        footerCompanyLine3: "© 2026 ReSpark. 収集のときめきを明るく。",
        categoryNav: "カテゴリー",
        categoryAll: "すべて",
        categoryAllProducts: "すべての商品",
        categoryFigure: "フィギュア／プラモデル",
        categoryTcg: "TCG",
        categoryLego: "レゴ",
        categoryArtToy: "アートトイ",
        categoryDoll: "人形",
        categoryFidget: "スクイーズ／フィジェットトイ",
        prohibited: "禁止アイテム",
        guide: "ガイド",
        terms: "利用規約",
        privacy: "プライバシーポリシー",
        youth: "青少年保護方針",
        help: "ヘルプセンター",
        supportFaq: "FAQ",
        supportNotices: "お知らせ",
        supportInquiries: "お問い合わせ",
        supportEvents: "イベント",
        myPageTitle: "マイページ",
        myPageGuestDescription: "ログインすると取引と設定がこのアカウントに集まります。",
        myPageEditProfile: "会員情報を編集",
        myPageStatWish: "お気に入り",
        myPageStatBuy: "購入",
        myPageStatSell: "出品",
        myPageTrade: "取引",
        myPageInfo: "マイ情報",
        myPageTradeHub: "取引情報",
        myPageSettings: "設定",
        myPageMyShop: "マイショップ",
        myPageMyShopDesc: "販売中・完了商品とレビュー",
        myPagePurchaseHistory: "購入履歴",
        myPagePurchaseHistoryDesc: "決済、配送、購入確定",
        myPageSaleHistory: "販売履歴",
        myPageSaleHistoryDesc: "配送、取引完了",
        myPageFavorites: "お気に入り商品",
        myPageFavoritesDesc: "気になる出品",
        myPageReceivedReviews: "受け取ったレビュー",
        myPageReceivedReviewsDesc: "もらった評価",
        myPageChat: "1:1チャット",
        myPageChatDesc: "取引の会話",
        myPageMemberInfo: "会員情報",
        myPageMemberInfoDesc: "ニックネームと写真",
        myPageAddresses: "配送先管理",
        myPageAddressesDesc: "受け取り住所",
        myPageAccounts: "口座管理",
        myPageAccountsDesc: "精算口座",
        myPageNotificationSettings: "通知受信設定",
        myPageNotificationSettingsDesc: "チャット・値下げ",
        myPageInbox: "通知ボックス",
        myPageInboxDesc: "受け取った通知",
        myPagePassword: "パスワード",
        myPagePasswordDesc: "認証後に変更",
        myPageSanctions: "制裁履歴",
        myPageSanctionsDesc: "ショップ制限",
        myPageMembership: "メンバーシップ",
        myPageMembershipDesc: "Spark VIP",
        myPageWithdraw: "退会",
        myPageWithdrawDesc: "アカウント削除",
    },
};

const CATEGORY_MESSAGE_KEY_BY_SLUG: Record<string, MessageKey> = {
    all: "categoryAllProducts",
    figure: "categoryFigure",
    tcg: "categoryTcg",
    lego: "categoryLego",
    "art-toy": "categoryArtToy",
    doll: "categoryDoll",
    fidget: "categoryFidget",
};

const CATEGORY_SLUG_BY_KO_LABEL: Record<string, string> = {
    전체: "all",
    "전체 상품": "all",
    "피규어/프라모델": "figure",
    TCG: "tcg",
    레고: "lego",
    아트토이: "art-toy",
    인형: "doll",
    "스퀴시/피젯토이": "fidget",
};

export function translate(locale: LocaleId, key: MessageKey): string {
    return MESSAGE_MAP[locale][key] ?? MESSAGE_MAP.ko[key];
}

// 카테고리 slug 또는 한국어 라벨을 헤더 언어에 맞는 표시명으로 바꾼다.
export function translateCategoryLabel(locale: LocaleId, slugOrLabel: string): string {
    const slug = CATEGORY_MESSAGE_KEY_BY_SLUG[slugOrLabel]
        ? slugOrLabel
        : CATEGORY_SLUG_BY_KO_LABEL[slugOrLabel];
    const key = slug ? CATEGORY_MESSAGE_KEY_BY_SLUG[slug] : undefined;

    if (!key) {
        return slugOrLabel;
    }

    return translate(locale, key);
}

export function applyDocumentLang(locale: LocaleId): void {
    if (typeof document === "undefined") {
        return;
    }

    document.documentElement.lang = toDocumentLang(locale);
}
