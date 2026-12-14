// 소셜 로그인 목업·로컬 데모용. 이메일 로그인은 회원 서비스 API를 쓴다.
export const TEST_ACCOUNT = {
    email: "tester@spark.market",
    password: "SparkTest1!",
    name: "김스파크",
    // 소셜 목업·데모 상점 공통 UUID. AuthSessionCookie isUuid(variant)를 통과해야 한다.
    memberId: "11111111-1111-4111-8111-111111111111",
} as const;
