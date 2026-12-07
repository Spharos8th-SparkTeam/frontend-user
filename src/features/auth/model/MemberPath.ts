// 요구사항 정의서의 회원 전용 화면 중 헤더와 상품 등록이 쓰는 경로
const MEMBER_ONLY_PREFIXES = ["/sell", "/chat", "/mypage", "/orders", "/favorites"] as const;

// 마이페이지 첫 화면은 비회원에게 로그인·회원가입 버튼을 보여 주므로 막지 않는다.
const MEMBER_OPEN_PATHS = ["/mypage"] as const;

// 확인 다이얼로그 없이 로그인으로 바로 보내는 회원 전용 경로
const MEMBER_AUTO_LOGIN_REDIRECT_PATHS = ["/mypage/reviews"] as const;

export function isMemberOnlyPath(pathname: string): boolean {
    if (MEMBER_OPEN_PATHS.some((path) => pathname === path)) {
        return false;
    }

    return MEMBER_ONLY_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
}

export function shouldAutoRedirectMemberPath(pathname: string): boolean {
    return MEMBER_AUTO_LOGIN_REDIRECT_PATHS.some(
        (path) => pathname === path || pathname.startsWith(`${path}/`),
    );
}

export function readNextPath(value: string | null): string {
    if (!value || !value.startsWith("/") || value.startsWith("//")) {
        return "/";
    }

    return value;
}

// 기존 쿼리를 유지한 채 파라미터를 덮어쓴다. path에 ?가 있어도 깨지지 않는다.
export function withSearchParams(
    path: string,
    params: Record<string, string | undefined>,
): string {
    const safePath = readNextPath(path);

    try {
        const url = new URL(safePath, "http://respark.local");

        for (const [key, value] of Object.entries(params)) {
            if (value === undefined || value === "") {
                continue;
            }

            url.searchParams.set(key, value);
        }

        return `${url.pathname}${url.search}${url.hash}`;
    } catch {
        return safePath;
    }
}
