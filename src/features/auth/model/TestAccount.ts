// 소셜 로그인 목업·로컬 데모용. 이메일 로그인은 회원 서비스 API를 쓴다.
export const TEST_ACCOUNT = {
    email: "tester@spark.market",
    password: "SparkTest1!",
    name: "김스파크",
    // 참고용. 실제 거래 조회 UUID는 서버 환경변수 TRADE_MEMBER_UUID를 쓴다.
    memberId: "11111111-1111-1111-1111-111111111111",
} as const;
