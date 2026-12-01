export const TEST_ACCOUNT = {
    email: "tester@spark.market",
    password: "SparkTest1!",
    name: "김스파크",
    // Gateway 연동 전 구매/배송 API의 X-Member-UUID. trade DB의 buyer/seller UUID와 맞춰야 한다.
    memberId: "11111111-1111-1111-1111-111111111111",
} as const;
