# frontend-user

수집품을 사고파는 ReSpark 사용자 화면입니다. 취향과 수집품이 머무는 프리미엄 C2C를 보여 줍니다.

## 주요 기능

구현된 화면은 메인, 상품 목록, 검색 목록, 상품 상세, 상품 등록, 상품 수정, 마이페이지, 회원정보 수정, 배송지 관리, 구매/판매 내역, 주문 상세, 1:1 채팅, 회원가입, 로그인입니다. 메인 인기상품, 신상품, 헤더·푸터의 물품 종류, 전체·카테고리·검색 상품 목록은 상품 서비스 API를 사용합니다. 회원가입(약관·이메일 인증·가입)과 이메일 로그인도 회원 서비스 API를 사용합니다. 상세, 등록, 채팅은 로컬 목업입니다. Google 소셜 가입·로그인은 NextAuth로 OAuth를 처리한 뒤 회원 서비스 소셜 API와 연동합니다.

- 메인(`/`): 상품 검색 제안, 카테고리 이동, 인기상품, 신상품, 찜. 인기상품과 신상품은 `GET /api/v1/products/main/popular`, `GET /api/v1/products/main/new` 결과입니다. 상품 카드 썸네일은 `mediaUrl`(없으면 `fileName`+`PRODUCT_MEDIA_BASE_URL`/S3)을 쓰고, `fileType`이 `VIDEO`면 이미지를 비웁니다. 상품 서비스가 판매완료를 제외한 후보 중 5개를 골라 주므로, 새로고침하면 같은 조건 안에서 구성이 바뀔 수 있습니다. 인기상품 전체보기는 `/c/all?sort=likes`, 신상품 전체보기는 `/c/all?sort=new`로 엽니다.
- 헤더와 푸터의 물품 종류는 `GET /api/v1/products/categories`의 1차 카테고리입니다. 전체 상품은 프론트 경로 `/c/all`입니다. 모바일 헤더는 사이드 메뉴, 로고, 검색 아이콘만 두고, 검색 아이콘을 누르면 검색창이 열립니다. 로그인 전 사이드 메뉴에는 로그인·회원가입·카테고리·언어가 있고, 로그인 후에는 프로필·알림·채팅·상품등록하기·카테고리·언어·로그아웃이 있습니다. 데스크톱은 가로 카테고리 칩, 헤더 검색창, 계정 버튼, 언어 선택을 유지합니다.
- 상품 목록(`/c/{slug}`): `GET /api/v1/products/categories/all`, `GET /api/v1/products/categories/{categoryUuid}`로 조회합니다. 국가·판매 상태·가격·정렬은 쿼리로 넘기고, 판매 상태 기본값은 전체입니다. 카드 썸네일 필드는 메인과 같습니다(`mediaUrl`·`fileName`·`fileSize`·`fileType`). 응답에 같은 상품이 여러 번 오면 unique한 뒤 25개 단위로 다시 나눕니다. 헤더의 전체 상품은 `/c/all`입니다.
- 검색 목록(`/search?q=`): `GET /api/v1/products?keyword=`로 상품명을 검색합니다. 카테고리·국가·판매 상태·가격·정렬·페이지(25개)는 쿼리로 넘깁니다. 검색어는 공백 기준 OR 매칭이며, 헤더 검색 제안은 아직 목업입니다. 카드 썸네일 필드는 메인·목록과 같습니다.
- 상품 상세(`/products/{id}`): `GET /api/v1/products/{productUuid}`로 상세를 불러옵니다. 갤러리·수정 미리보기는 `medias`의 `mediaUrl`(없으면 `fileName`+`PRODUCT_MEDIA_BASE_URL`/S3)을 `sortOrder` 순으로 쓰고, `fileType`이 `IMAGE`인 항목만 사진으로 표시합니다. 가격·설명·조회수·찜 수·배송 정보·판매자 프로필을 보여 주며, 찜·신고·채팅·구매신청은 로그인한 회원만 진행합니다. 내가 등록한 상품이면 수정과 삭제를 보여 줍니다. 판매자 카드의 닉네임·프로필 사진은 `GET /api/v1/users/{userId}/public-profile`(비로그인 가능)만 쓰고, 카드를 누르면 `/sellers/{id}` 상점으로 이어집니다. 응답의 `profileImageKey`는 S3 object key로 두고, Next 서버가 Presigned GET으로 표시합니다. 정지·탈퇴·없음으로 공개 프로필이 404이면 로컬 닉네임·사진을 보여 주지 않습니다. API가 연결되지 않을 때만 로컬 상점 프로필을 폴백합니다. 헤더·마이페이지 본인 프로필(`GET /api/v1/users/{userId}`)과는 별도입니다.
- 상품 등록(`/sell`): 사진·동영상 첨부, 대표 이미지, 개별 미디어 삭제(슬롯 ×), 상품 정보 입력, 미리보기, 매물 등록. `POST /api/v1/products`와 TEMP 미디어를 사용합니다. 화면 진입 시 `DELETE /api/media/temp`로 본인 활성 TEMP를 일괄 정리하고, 개별 제거 시 `DELETE /api/media/temp/{mediaUuid}`로 단건 삭제합니다.
- 상품 수정(`/sell/{id}`): 내가 등록한 상품을 `PUT /api/v1/products/{productUuid}`로 수정합니다. 유지·삭제·추가한 미디어는 TEMP 재등록 후 `mediaUuids`로 교체하고, 판매완료 유지 시에는 상태만 바꿀 수 있습니다. 기존 사진 재사용은 수정 페이지 grant로 상품 소유와 등록 미디어를 확인하고, 업로드 키 `product/<파일>`과 더미 키의 앞 `/`를 허용합니다. **선행 배포:** 상세 `medias`의 `fileType`·`fileSize`·`fileName`과 PUT `mediaUuids` 교체를 모두 지원하는 `backend-product`(`feature/45-productUpdateMediaConfirm` 또는 `feature/47-productMediaTempDelete` 이상). `develop`만 있으면 기존 사진 키가 수정 목록에서 빠져 설명만 바꿔도 저장이 중단됩니다. 다른 사람의 상품이면 수정할 수 없다는 안내를 보여 줍니다.
- 상품 삭제: 상세의 내 상품 관리에서 `DELETE /api/v1/products/{productUuid}`를 호출한 뒤 내 상점으로 이동합니다. product·미디어는 soft delete입니다.
- 마이페이지(`/mypage`): 찜·구매·판매 건수와 거래·설정 메뉴를 보여 줍니다. 로그인한 회원의 닉네임·프로필 사진은 `GET /api/v1/users/{userId}`(본인 프로필)로 불러오고, 헤더 아바타도 같은 API를 씁니다. 본인 `profileImageKey`도 서버에서 Presigned GET URL로 바꿉니다. 공개 프로필 API는 쓰지 않습니다. 본인 프로필 조회가 실패하면 같은 세션에서 짧게 재시도하고, 표시 URL 캐시는 Presigned 만료 전에 다시 받아 갱신합니다. 로그인한 회원의 구매·판매 건수는 주문 목록과 같은 구매/배송 조회로 `GET /api/v1/orders/counts`의 `purchaseCount`, `saleCount`를 받습니다. 목록과 같이 결제 완료 이후 거래만 셉니다. 비회원은 0입니다. 조회 중이거나 실패하면 구매·판매 숫자를 비우고, 실패 문구를 보여 줍니다. 세션이 만료되면 표시 로그인을 지웁니다. 비회원도 이 화면은 볼 수 있고, 로그인·회원가입 버튼이 나옵니다. 비회원의 내 상점은 로그인으로 이동하고, 로그인 뒤에 `/sellers/me`로 돌아옵니다. 구매·판매 내역은 `/orders`, 받은 리뷰는 `/mypage/reviews`, 1:1 채팅은 `/chat`으로 이어집니다. 닉네임 옆 연필과 설정 메뉴의 회원 정보는 `/mypage/profile`로 이동합니다.
- 받은 리뷰(`/mypage/reviews`): 현재 회원 `memberId`와 리뷰 `sellerId`가 같은 항목만 집계해 전체 수·별점 평균·목록을 보여 줍니다. 목록에는 상품 썸네일·상품명·구매자 닉네임·등록 일시·별점·후기·미디어 보관 만료일이 있고, 20개씩 무한 스크롤로 이어집니다. 목업 상품 슬러그는 상세 404를 피하려고 링크로 연결하지 않습니다. 내가 쓴 리뷰는 보이지 않습니다. 비회원은 확인 클릭 없이 `/login?next=/mypage/reviews`로 이동합니다. 리뷰 API 연동은 후속입니다.
- 회원정보 수정(`/mypage/profile`): 프로필 사진 첨부와 닉네임 수정이 가능하고 이메일은 변경할 수 없습니다. 조회·저장은 `GET/PATCH /api/v1/users/{userId}`를 씁니다. 새 사진은 Next `POST /api/profile/upload-url`로 Presigned URL을 받아 팀 S3 버킷 `profile/{uuid}.ext`에 올린 뒤, `profileImageKey`에 object key를 저장합니다. 업로드 URL은 Gateway·회원 서비스로 로그인 토큰을 확인한 뒤에만 발급하고, 저장 때는 `uploadGrant`로 현재 회원이 올린 객체인지 확인합니다. 상점 로컬 프로필에도 object key를 두고, 조회 때 Presigned GET으로 표시합니다. 헤더·마이페이지 표시는 같은 본인 프로필 조회로 받으며, private 버킷이면 Presigned GET URL로 보여 줍니다. 서명 URL은 만료 전에 다시 발급하고, 본인 프로필 조회가 실패하면 같은 세션에서 짧게 재시도합니다. 닉네임은 중복 확인 후 저장합니다. 로그인한 회원만 접근할 수 있습니다.
- 비밀번호 변경(`/mypage/password`): 로그인한 회원만 접근할 수 있습니다. `POST /api/v1/email/verifications`에 purpose `PASSWORD_CHANGE`로 인증번호를 받고, 확인 200의 `verificationToken`과 현재 비밀번호로 `PATCH /api/v1/auth/password`를 호출합니다.
- 회원 탈퇴(`/mypage/withdraw`): 로그인한 회원만 접근할 수 있습니다. `POST /api/v1/email/verifications`에 purpose `WITHDRAW`로 인증번호를 받고, 확인 200의 `verificationToken`과 현재 비밀번호(`currentPassword`)로 `DELETE /api/v1/users/{userId}`를 호출합니다. 성공하면 세션을 지우고 홈으로 이동합니다. 확인 창에서 거래 기록이 있으면 이메일·계좌·주소 5년 보관 안내를 보여 줍니다.
- 배송지 관리(`/mypage/addresses`): `GET/POST/PATCH/DELETE /api/v1/users/{userId}/address`로 목록 조회·등록·수정·삭제를 합니다. `city`·`adminArea`·`country`(영문 2자)·`postcode`를 포함하며 `addressDetail`은 선택입니다. 최대 10개, 기본 배송지는 1개이며 기본 배송지 삭제는 서버가 거절합니다. 로그인한 회원만 접근할 수 있습니다. **선행:** backend-user `feature/41-usShippingAddress` 이상.
- 계좌 관리(`/mypage/accounts`): Stripe Connect 정산 계좌를 연동합니다. 신규는 `ONBOARD`, 수정은 `UPDATE`로 Stripe 호스팅 화면으로 이동합니다. 추가 은행은 Stripe.js `btok_`를 `POST .../payout-accounts`로 보내 기존 계좌를 유지한 채 붙입니다. 인증이 끝난 계좌만 있으면 목록·상태만 조회합니다. Stripe 복귀 직후이거나 등록이 미완료이거나 계좌가 `PENDING`이면 `sync`로 반영한 뒤 `GET .../payout-accounts`로 목록을 나열합니다. `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`가 필요하며 Next 빌드 시점에 번들에 들어갑니다. 로그인한 회원만 접근할 수 있습니다.
- 1:1 채팅(`/chat`, `/chat/{roomId}`): 대화 목록과 메시지 화면을 나란히 보여 줍니다. 메시지 안 사진·동영상은 1:1 정방형으로 보여 줍니다. 메시지 전송·첨부(png/jpg/jpeg/mp4/mov, 최대 10개)·번역하기·나가기는 목업입니다. 신고는 API 연동 전이라 준비 중 안내만 보여 주고, 접수 완료로 표시하지 않습니다. 목업 방에서는 **구매→결제 프로토타입**으로 구매 신청 → 판매 승인(발송지·정산 계좌 팝업) / 거절 확인 → 결제 요청 카드 → `/payments/checkout/{purchaseUuid}` → 결제 완료 카드 순으로 이어집니다. 판매 승인 시 발송지(주소)와 정산 계좌를 선택하는 창이 뜨며, 확인 후 목업 방에 결제 요청 카드가 붙습니다. 상단 목업 역할 전환은 목업 방에서만 구매자/판매자를 바꿉니다. 메시지가 없는 방은 목록에 두지 않는 규칙을 따르며, 로그인한 회원만 볼 수 있습니다. `CHAT_API_URL`이 있으면 채팅방 목록·생성·나가기·읽음·메시지 목록/전송을 채팅 서비스 REST(`/api/v1/chats`)로 호출하고, 없거나 연결 실패 시 목업으로 폴백합니다. 채팅 화면의 목록·단건·메시지 조회·전송·읽음은 Next `GET/POST /api/chats`로 호출해, 메시지 전송·수신 때 화면이 다시 그려지지 않게 합니다. 메시지 전송은 REST만 쓰고, Gateway WebSocket(`NEXT_PUBLIC_CHAT_WS_URL`)은 구독·수신에만 사용합니다. STOMP CONNECT는 회원 Access Token(`Authorization: Bearer`)을 쓰며, 구독은 `/user/queue/rooms/{chatRoomId}`입니다. REST도 Gateway에 Access Token(`Authorization: Bearer`)을 보내며, `X-Member-UUID`·`X-Internal-Token`은 Gateway가 붙입니다. `/chat` 진입 시 WebSocket 연결을 시도하며, Gateway `/ws`가 없으면 소수 실패 후 재시도를 멈춥니다. 실채팅 첨부는 Next `POST /api/media/upload-url`(`purpose=chat`)로 S3에 올린 뒤 메시지 `mediaKeys`에 object key를 넣습니다. 채팅 키는 `{S3_CHAT_UPLOAD_PREFIX}/{memberId}/{uuid}.{ext}`이며 backend-chat `feature/45-chatMediaKeyContract`와 맞춥니다. 표시 URL은 응답 `mediaUrls`를 먼저 쓰고, 없으면 `CHAT_MEDIA_BASE_URL`(비면 `PRODUCT_MEDIA_BASE_URL`·S3)로 만듭니다. 실채팅 메시지는 본문 최대 2000자이고, 1초 안 5번째 전송까지 저장한 뒤 10초 잠급니다. 전송 실패 `429`/`9000`이면 같은 잠금 안내를 보여 줍니다. 외부결제·개인정보 문구를 보내면 `EXTERNAL_PAYMENT_WARNING`·`PERSONAL_INFO_WARNING` 시스템 카드를 서버 본문으로 보여 줍니다. 채팅 목록·상세의 상품 카드는 방 스냅샷이 있어도 `GET /api/v1/products/categories/all` 첫 페이지의 현재 제목·가격·썸네일·판매 상태로 덮습니다. 같은 상품 카드는 짧게 캐시하고, WebSocket으로 일반 텍스트는 스레드에 바로 붙이며, 거래·경고·첨부 메시지는 화면을 유지한 채 메시지·목록 메타만 다시 읽습니다. 활성 방의 판매자·구매자 역할은 상세 조회 값을 유지합니다. 목록 첫 페이지에 없는 상품은 상세 GET으로 보강하지 않고 방 스냅샷을 유지합니다. 구매 신청·결제 시스템 메시지는 신청 시점 스냅샷을 유지합니다. 구매 시스템 카드는 `purchaseId`로 `GET /api/v1/orders/{tradeId}`를 조회해 수락 대기일 때만 판매자 승인·거절을, 결제 대기일 때만 구매자 결제하기를 켭니다. 결제 완료 카드가 있으면 승인 상태보다 완료를 우선해 결제하기 버튼을 숨깁니다. 실채팅 UUID 방의 구매 신청은 거절·취소가 아닌 활성 신청이 있으면 그 거래를 재사용하고, 없을 때만 `POST /api/v1/orders`(`productId`, `chatRoomId`, `buyerNickname`, `sellerNickname`)로 거래를 만든 뒤 `POST /api/v1/chats/{chatRoomId}/system-messages`에 `PURCHASE_REQUEST`와 거래 UUID를 남깁니다. 판매 승인 창은 거래 UUID로 `GET /api/v1/orders/{tradeId}`를 읽어 `productTitle`·`productPriceAmount`를 보여 줍니다. 실거래 승인 창의 정산 계좌는 승인 API가 계좌를 받지 않으므로 기본 인증 계좌를 읽기 전용으로 보여 줍니다. 판매 승인은 `POST /api/v1/orders/{tradeId}/accept`(`addressId`) 뒤 `PAYMENT_REQUEST`, 거절은 `POST /api/v1/orders/{tradeId}/reject` 뒤 `PURCHASE_REJECTED`입니다. 상품 상세에서 구매 신청이 실패하면 상세에 머물러 사유를 보여 줍니다. 실채팅 결제 요청의 `purchaseId`가 거래 UUID이면 목업 상품 스냅샷 없이 **결제하기**를 보여 주고, 체크아웃은 `GET /api/v1/orders/{tradeId}`로 상품·금액을 읽습니다. 구매 서비스도 같은 시스템 메시지를 outbox로 보내며, 같은 방·거래·코드 재호출은 기존 카드를 반환합니다. 거래는 성공했는데 채팅 카드만 실패하면 안내와 다시 시도를 보여 줍니다. 이미 나간 구매자가 같은 상품으로 채팅방을 다시 만들면 `409`/`4090`으로 안내하고 목업 방으로 바꾸지 않습니다. 목업 방의 로컬 거래 카드는 실채팅에 올리지 않습니다. 번역하기는 채팅 API 연동 시 Google Cloud Translation을 쓰고, 미연동 시에만 목업입니다.
- 결제 체크아웃(`/payments/checkout/{purchaseUuid}`): 채팅 결제 요청의 **결제하기**로 진입합니다. 목업 `purchaseId`는 채팅 스냅샷으로, 실거래 UUID는 `GET /api/v1/orders/{tradeId}`로 거래를 읽습니다. 주문 상품의 제목·썸네일은 캐시·목록 첫 페이지로 보강하고, 없으면 거래 스냅샷으로 진행합니다. 상세 GET으로 조회수를 올리지 않습니다. 금액은 거래 스냅샷(`productPriceAmount` + `deliveryFeeAmount`)을 그대로 보여 줍니다. Stripe 청구 금액도 이 거래 스냅샷을 따릅니다. 실거래는 주문에 저장된 구매자 배송지가 있으면 그 주소로 결제합니다. 저장된 주소가 선택한 배송지와 다르면 결제를 멈추고 저장된 주소를 다시 확인합니다. 없으면 주소록 기본 배송지를 보여 주고, 결제 전에 선택한 주소를 `POST /api/v1/orders/{tradeId}/buyer-address`로 거래에 저장한 뒤 저장된 주소가 선택과 같을 때만 `POST /api/v1/payments`로 이어집니다. 저장은 구매자·`AWAITING_PAYMENT`·Checkout 연결 전에만 되고, 실패하면 결제를 열지 않습니다. 목업 결제는 주소록에서 배송지를 고른 뒤 제출합니다. 실거래는 필수 약관 동의 후 `POST /api/v1/payments`로 결제를 만들고 Stripe Checkout으로 이동합니다. 목업 거래는 프로토타입으로 제출·채팅 결제 완료 카드만 반영합니다. 목업 배송지가 없으면 `/mypage/addresses`에 주소를 먼저 등록합니다. 판매 승인 전에는 `/mypage/accounts`에 정산 계좌도 필요합니다.
- 결제 결과(`/payments/success`, `/payments/cancel`): query `paymentUuid`로 `GET /api/v1/payments/{paymentUuid}`를 조회합니다. 성공 화면은 `PROCESSING`이면 웹훅 반영을 기다립니다. 결제 상태가 `SUCCEEDED`이면 구매자가 환불 사유와 `Idempotency-Key`로 `POST /api/v1/payments/{paymentUuid}/refund`를 호출하고, 최근 환불은 `GET /api/v1/payments/{paymentUuid}/refund`로 보여 줍니다. 신규 요청은 조회 결과가 404이거나 재시도 가능한 `FAILED`일 때만 엽니다. `READY`이면 저장된 키와 사유를 그대로 다시 보내고, `PROCESSING`이면 환불 상태를 다시 조회합니다. `FAILED` 재요청은 실패한 `refundUuid`마다 키를 한 번만 바꾸고, 전송한 뒤에는 그 키와 사유를 함께 유지합니다. 폴링에서 `SUCCEEDED`를 확인하면 환불 완료 표시를 먼저 반영하고, 결제 원장·거래 결제 상태 재조회는 기존 상세 조회가 담당합니다. 환불이 없으면 조회는 404입니다. `NEXT_PUBLIC_PAYMENT_REFUND_ENABLED`가 `true`일 때만 환불 버튼과 제출을 엽니다. 결제 서비스는 `SUCCEEDED`이면 전액 환불을 받고 거래 단계는 검증하지 않으므로, 운영 기본값은 꺼 둡니다. 환불이 끝나면 결제 원장은 `REFUNDED`가 되고, 구매 거래 `paymentStatus`가 `REFUNDED`가 될 때까지 이전 조회가 끝난 뒤 다시 읽습니다. 조회 실패도 재시도 횟수에 넣고, 이미 확인한 환불 완료 원장은 같은 `paymentUuid`에서만 유지합니다. 결제 원장 조회가 최대 횟수에 이르면 환불 동기화 확인 중 안내를 끝내고 타임아웃을 보여 줍니다.
- 구매/판매 내역(`/orders?tab=buy|sale`): `GET /api/v1/orders`, `GET /api/v1/orders/sell`로 구매/배송 서비스 목록을 불러옵니다. 요구사항 정의서 기준으로 구매는 진행 중·구매확정·거래 취소, 판매는 진행중·거래완료·거래취소 필터를 둡니다. 카드는 5열 그리드이고 25개씩 더 보기로 이어집니다. 구매 건은 `PAID`/`SHIPPING`/`DELIVERED`일 때 목록에서 `POST /api/v1/orders/{tradeId}/confirm`으로 구매 확정할 수 있습니다. 구매·판매 진행 중 거래는 `GET /api/v1/cancel-reasons` 사유를 고른 뒤 `POST /api/v1/orders/{tradeId}/cancel`로 취소합니다. 결제 후 취소는 `CANCEL_REQUESTED`가 되면 취소 버튼을 다시 보여 주지 않습니다. 판매 상세에서 결제 완료(`PAID`) 거래는 `POST /api/v1/orders/{tradeId}/shipments`로 운송장을 등록합니다. 배송 조회는 상세에서 `GET /api/v1/orders/{tradeId}/shipments`로 확인합니다. 로그인한 회원만 볼 수 있고 내역은 삭제할 수 없습니다.
- 주문 상세(`/orders/{id}`): `GET /api/v1/orders/{tradeId}`로 거래 상세를 불러옵니다. 상품 제목·썸네일은 캐시·목록 첫 페이지로 보강하고, 없으면 거래 스냅샷을 유지합니다. 상세 GET으로 조회수를 올리지 않습니다. 금액은 거래 스냅샷을 유지합니다. 상품을 찾지 못하면 거래 스냅샷으로 진행합니다. 구매 상세에 `paymentUuid`(또는 `paymentId`)가 있고 `PAYMENT_API_URL`이 있으면 `GET /api/v1/payments/{paymentUuid}`로 결제 수단·상태·승인/취소/환불 시각·금액을 보강합니다(구매자 본인만). 결제 일시는 승인 시각(`approvedAt`)만 쓰고, 시도 생성 시각(`createdAt`)은 쓰지 않습니다. **선행 배포:** `backend-purchase-delivery` 거래 상세가 해당 주문의 결제 UUID를 내려줘야 합니다([backend-purchase-delivery#34](https://github.com/Spharos8th-SparkTeam/backend-purchase-delivery/issues/34)). 현재 `develop`의 `TradeDetailResponse`에는 필드가 없어 UUID 없이 반환되면 결제 보강을 건너뜁니다. 배포 전 확인: 구매자 주문 상세 응답의 UUID로 결제 금액·수단이 화면에 보이는지. 실거래 결제 생성은 체크아웃에서 Stripe Checkout으로 이어집니다. 구매 상세는 배송지·결제와 배송 조회·채팅하기를 두고, 구매 확정·거래 취소는 목록과 같은 API를 사용합니다. 결제 원장 상태가 `SUCCEEDED`이고 환불 조회가 404이거나 재시도 가능한 `FAILED`이면 구매자가 `POST /api/v1/payments/{paymentUuid}/refund`로 전액 환불을 요청합니다. `READY`이면 저장된 키와 사유를 그대로 다시 보냅니다. 최근 환불은 `GET /api/v1/payments/{paymentUuid}/refund`로 상태·사유·요청/완료 시각을 보여 주고, 환불이 없으면 404입니다. 폴링에서 `SUCCEEDED`를 확인하면 환불 완료 표시를 먼저 반영하고, 주문 상세 재조회는 기존 조회가 담당합니다. 판매 상세에는 환불 버튼을 두지 않습니다. `NEXT_PUBLIC_PAYMENT_REFUND_ENABLED`가 `true`일 때만 환불 버튼과 제출을 엽니다. 결제 서비스는 `SUCCEEDED`이면 전액 환불을 받고 거래 단계는 검증하지 않으므로, 운영 기본값은 꺼 둡니다. 환불 진행 중과 환불 완료 뒤에는 구매 확정·운송장 등록을 숨기고, 거래 `paymentStatus=REFUNDED`가 될 때까지 이전 조회가 끝난 뒤 상세를 다시 읽습니다. 판매 상세는 구매자 환불 API를 읽지 않으므로 거래 `paymentStatus`가 `REFUND_PENDING`이면 운송장 등록을 숨깁니다. 구매/배송 서비스의 운송장 등록·구매 확정은 현재 `REFUNDED`만 `TRADE_PAYMENT_REFUNDED`로 거절합니다. 조회 실패도 재시도 횟수에 넣고, 이미 확인한 환불 완료 상태는 결제 원장 조회가 잠시 실패해도 유지합니다. 구매 확정·운송장 등록이 `TRADE_PAYMENT_REFUNDED`로 거절되면 그 메시지를 보여 줍니다. 확정 후에는 리뷰 남기기를 보여 줍니다. 판매 상세는 진행중·정산 완료·거래 취소 상태별로 거래·정산 정보를 나누고, 진행 중이면 거래 취소를 보여 줍니다. 구매·판매 상세의 배송 조회는 `GET /api/v1/orders/{tradeId}/shipments`로 택배사·운송장 번호·배송 상태·스캔 이력을 보여 줍니다. 배송 정보가 없으면 등록 전 안내를, 조회가 실패하면 오류 문구를 보여 줍니다. 판매 상세는 결제 완료(`PAID`)일 때 운송장 등록을 보여 주고, 택배사와 운송장 번호를 받아 `POST /api/v1/orders/{tradeId}/shipments`를 호출합니다. 등록 후 거래는 배송중이 됩니다.
- 회원가입(`/signup`): 피그마 시안에 맞춰 이메일 인증 → 인증번호 확인 → 비밀번호 → 약관 동의 → 완료의 단계 UI로 보여 줍니다. `GET /api/v1/terms`의 시행 중인 약관 목록을 바로 보여 주고, 각 약관 `contentUrl` 본문은 자세히 보기를 눌렀을 때만 조회합니다. 본문 조회 실패는 해당 약관 팝업에만 표시합니다. `POST /api/v1/email/verifications`로 인증번호를 받은 뒤 `POST /api/v1/auth/signup`으로 가입합니다. 인증번호는 이메일로 오고, 닉네임은 서버가 만듭니다. 가입 `201`은 계정만 만들므로, 이어서 `POST /api/v1/auth/login`으로 액세스 토큰을 받습니다. 자동 로그인이 성공하면 완료 뒤 마켓으로 이동하고 헤더는 회원 메뉴로 바뀝니다. 자동 로그인이 실패하면 토큰 없는 세션을 만들지 않고 로그인 안내와 `/login` 이동만 제공합니다. Google 소셜 가입은 약관 동의 후 NextAuth Google OAuth로 이동하고, 콜백에서 먼저 `POST /api/v1/auth/social/login`을 시도합니다. 미연결(401/4106)이고 추가 확인이 없으면 `POST /api/v1/auth/social/signup` 뒤 다시 소셜 로그인합니다. 요청 본문은 `provider`, `idToken`, `preferredLanguage`, `agreements`이며 필요 시 `email`·`verificationToken`만 추가합니다. `providerUserId`와 `nickname`은 보내지 않고 닉네임은 서버가 만듭니다. `idToken`은 Auth.js 암호화 JWT에만 두고 `/api/auth/session`·pending 쿠키에는 넣지 않습니다. `emailInputRequired`가 아니면 가입 요청에 Google 이메일만 보냅니다. 자체 이메일 확인이 필요하면 `/auth/social/signup`에서 `purpose=SOCIAL_SIGNUP` 인증 후 가입을 마칩니다. 실연동은 회원 #32·`member-social-account` SQL·`GOOGLE_CLIENT_ID`(=`AUTH_GOOGLE_ID`)·Gateway의 `POST /api/v1/auth/social/login`·`/social/signup` 공개 배포 뒤에만 `GOOGLE_SOCIAL_AUTH_READY=true`와 `AUTH_GOOGLE_ID`·`AUTH_GOOGLE_SECRET`·`AUTH_SECRET`으로 버튼을 엽니다. 그 전에 열면 401로 실패합니다. 가입만 성공하고 이어진 로그인이 실패하면 "가입은 완료됐어요. 다시 로그인해 주세요."로 안내합니다.
- 로그인(`/login`): `POST /api/v1/auth/login`으로 이메일 로그인을 합니다. 본문은 회원 프로필이고, 액세스 토큰은 응답 헤더 `Authorization: Bearer` 값입니다. 프론트는 이 헤더 전체를 HttpOnly 쿠키에 두고, 브라우저 저장소에는 표시용 프로필만 둡니다. 주문 조회는 쿠키의 토큰을 HS256으로 검증한 뒤 `sub`를 씁니다. Google 로그인은 NextAuth OAuth 후 `POST /api/v1/auth/social/login`에 `{ provider, idToken }`만 넣어 액세스 토큰을 받습니다. 미가입이면 401/4106과 함께 `email`·`emailInputRequired`·`emailVerificationRequired`로 `/auth/social/signup` 가입 화면을 엽니다. `GOOGLE_SOCIAL_AUTH_READY`가 꺼져 있고 `ALLOW_DEMO_AUTH=true`일 때는 Google 버튼이 로컬 데모 세션으로 동작합니다. 소셜 로그인은 Google만 제공합니다. 로그아웃은 서버 쿠키 삭제가 성공한 뒤에만 화면 세션을 지우고, 실패하면 재시도를 안내합니다. 토큰 갱신은 아직 연결하지 않았습니다. 로그아웃 상태에서 회원 전용 화면으로 들어가면 로그인 안내 후 로그인 페이지로 이동합니다. 상품 썸네일의 찜도 로그인한 회원만 반영되고, 비회원이 누르면 같은 로그인 안내가 뜹니다. 비밀번호 찾기는 `/forgot`로 이어집니다.
- 비밀번호 찾기(`/forgot`): 가입 이메일로 `POST /api/v1/email/verifications`(purpose `PASSWORD_RESET`) 인증번호를 받은 뒤, 확인 200의 `verificationToken`과 새 비밀번호(10~20자)로 `POST /api/v1/auth/password/reset`을 호출합니다. 로그인 없이 진행하며, 성공 후 로그인으로 이동합니다.

- 인기상품은 찜이 많은 순이고, 같으면 조회수가 높은 순입니다. 신상품은 등록일이 최근인 순입니다. 판매완료 상품은 메인 목록에서 빠집니다.
- 상품 등록에서 사진은 최대 10개까지 여러 장 선택할 수 있습니다. 사진을 첫 칸으로 옮기면 대표 이미지가 되고, 동영상은 대표가 되지 않습니다.
- 매물 등록을 완료하면 선택한 카테고리 경로(`/c/{slug}`)로 이동합니다.

화면 문구는 한국어만 사용합니다.

## 기술 스택

- TypeScript
- Next.js 16.4.6 (App Router)
- React 19.3.0
- NextAuth (Auth.js) 5 — Google OAuth
- Tailwind CSS 4
- lucide-react
- @stomp/stompjs
- ESLint
- Prettier

## 디렉터리 구조

```
src/
├── app/
│   ├── layout.tsx
│   ├── (main)/
│   │   ├── layout.tsx
│   │   ├── page.tsx          # 메인
│   │   ├── c/[slug]/page.tsx # 상품 목록
│   │   ├── search/page.tsx   # 검색 목록
│   │   ├── products/[id]/page.tsx # 상품 상세
│   │   ├── sellers/[id]/page.tsx  # 판매자 프로필
│   │   ├── sell/page.tsx     # 상품 등록
│   │   ├── sell/[id]/page.tsx # 상품 수정
│   │   ├── mypage/page.tsx   # 마이페이지
│   │   ├── mypage/profile/page.tsx # 회원정보 수정
│   │   ├── mypage/reviews/page.tsx # 받은 리뷰
│   │   ├── mypage/addresses/page.tsx # 배송지 관리
│   │   ├── favorites/page.tsx # 찜한 상품
│   │   ├── orders/page.tsx   # 구매/판매 내역
│   │   ├── orders/[id]/page.tsx # 주문 상세
│   │   ├── payments/checkout/[purchaseUuid]/page.tsx # 결제 체크아웃
│   │   ├── payments/success/page.tsx # 결제 결과
│   │   ├── payments/cancel/page.tsx # 결제 취소·중단
│   │   ├── chat/page.tsx     # 1:1 채팅 목록
│   │   └── chat/[roomId]/page.tsx # 채팅방
│   ├── (guest)/
│   │   ├── layout.tsx
│   │   └── login/page.tsx    # 로그인
│   ├── (auth)/
│   │   ├── layout.tsx        # 회원가입 전용 레이아웃
│   │   └── signup/page.tsx   # 회원가입
│   └── api/auth/[...nextauth]/route.ts # NextAuth 핸들러
├── auth.ts                   # NextAuth(Google) 설정
├── components/
│   ├── atoms/
│   ├── molecules/
│   ├── organisms/
│   ├── templates/
│   └── pages/
├── features/
│   ├── auth/
│   │   └── api/          # 회원가입·이메일 로그인 API
│   ├── review/           # 받은 리뷰 목업
│   ├── chat/
│   │   ├── api/          # 채팅 목업 API
│   │   ├── mocks/
│   │   └── model/
│   ├── address/
│   │   ├── api/          # 배송지 CRUD API
│   │   └── model/
│   ├── mypage/
│   ├── order/
│   │   ├── api/          # 구매/판매 내역·상세 API
│   │   ├── mocks/
│   │   └── model/
│   └── product/
│       ├── api/
│       ├── mocks/
│       └── model/
└── shared/config/
```

`(main)`·`(guest)`·`(auth)` 라우트 그룹은 주소에 포함되지 않습니다. 메인·게스트는 `MainTemplate` 헤더와 푸터를 쓰고, 회원가입은 시안용 `AuthShell`을 씁니다.

## 실행 방법

```bash
npm install
npm run dev
```

개발 서버 주소는 `http://localhost:3000`입니다.

소셜 로그인 목업에 쓰는 데모 계정은 `src/features/auth/model/TestAccount.ts`에 있습니다. 이메일 로그인은 회원 서비스에 가입된 실제 계정이 필요합니다. 비밀번호와 액세스 토큰은 README에 적지 않습니다.

상품 서비스 주소는 `.env`의 `PRODUCT_API_URL`, 회원 서비스는 `USER_API_URL`, 구매/배송 서비스는 `TRADE_API_URL`, 결제 서비스는 `PAYMENT_API_URL`입니다. `USER_API_URL`은 로컬에서 회원 서비스 직행(`http://localhost:8081`)을 씁니다. 비회원 공개 프로필 `GET /api/v1/users/{userId}/public-profile`은 Authorization 없이 호출하므로, Dev/Prod에서도 Gateway가 해당 GET을 공개 허용하기 전에는 회원 서비스 직행 URL을 유지합니다. Gateway 경유 시 401이면 판매자 닉네임 조회가 실패합니다. Gateway 401은 404가 아니라서 로컬 상점 프로필 폴백이 적용될 수 있습니다. `PAYMENT_API_VIA_GATEWAY=true`면 Gateway(Access Token), `false`면 결제 직접 호출(`X-Internal-Token`)이며, 값을 생략한 경우에만 URL 포트 8000으로 Gateway를 추정합니다. 직접 호출은 `GATEWAY_INTERNAL_TOKEN_SECRET`을 맞춥니다. 상품 이미지 상대 경로는 `PRODUCT_MEDIA_BASE_URL`과 합치고, 해당 호스트는 `next.config.ts`의 `images.remotePatterns`에도 반영됩니다. 채팅 첨부 상대 경로는 `CHAT_MEDIA_BASE_URL`을 먼저 쓰고, 비우면 상품 미디어 베이스·S3 버킷 URL을 씁니다. 미디어 S3 Presigned 업로드 URL은 Next `POST /api/media/upload-url`에서 발급하며 `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME`, `S3_UPLOAD_PREFIX`, `S3_CHAT_UPLOAD_PREFIX`, `S3_PROFILE_UPLOAD_PREFIX`를 씁니다. 프로필 사진은 Next `POST /api/profile/upload-url`로 같은 버킷의 `profile/{uuid}.ext`(`S3_PROFILE_UPLOAD_PREFIX`, 기본 `profile`)에 올리고, 회원 API `profileImageKey`에는 object key만 저장합니다. 업로드 URL 발급 전에 `USER_API_URL`의 본인 프로필 GET으로 로그인 토큰을 확인하고, 저장 때는 업로드 때 받은 `uploadGrant`로 현재 회원 소유인지 검증합니다. 프로필 사진 표시는 허용된 object key만 Presigned GET으로 바꿉니다. `PRODUCT_MEDIA_BASE_URL`이 비어 있으면 공개 S3 URL은 private 버킷에서 403이 날 수 있어, 상점 표시도 Presigned GET을 씁니다. 채팅 업로드 키는 `{S3_CHAT_UPLOAD_PREFIX}/{memberId}/{uuid}.{ext}`입니다. S3 PUT는 발급 때 명시한 `Content-Length`(최대 20MiB)로 크기를 제한합니다. S3 PUT 성공 뒤 파일 메타는 Next `POST /api/media/temp`가 발급 grant·HeadObject로 소유·크기·형식을 확인한 다음 상품 서비스 `POST /api/v1/products/media/temp`로 저장하며, `GATEWAY_INTERNAL_TOKEN_SECRET`이 상품 서비스와 같아야 합니다. 판매 등록·수정 화면 진입 시 Next `DELETE /api/media/temp`로 본인 활성 TEMP를 일괄 정리하고, 개별 제거 시 `DELETE /api/media/temp/{mediaUuid}`로 단건 삭제합니다(상품 서비스 `DELETE /api/v1/products/media/temp`, `DELETE /api/v1/products/media/temp/{mediaUuid}`). **배포 순서:** 판매 미디어 등록·수정 FE보다 먼저, TEMP 저장(`POST /api/v1/products/media/temp`)·상품 생성/수정의 `mediaUuids` 확정·상세 `medias`의 `fileType`/`fileSize`를 지원하는 `backend-product`(`feature/45-productUpdateMediaConfirm` 또는 `feature/47-productMediaTempDelete` 이상)를 배포해야 합니다. 해당 버전에서 기존 사진 유지·일부 삭제·신규 추가 저장을 확인합니다. `develop`만 있으면 S3 PUT 이후 등록이 막히거나, 수정 시 원본 키가 빠져 저장이 중단됩니다. 수정 TEMP 재등록은 공개 상세 GET(조회수+)을 쓰지 않고 판매자 UUID·S3 소유·수정 화면 medias로 확인합니다. 로그인 액세스 토큰은 HttpOnly 쿠키에 opaque로 두고, 서명 검증은 Gateway·백엔드에 맡깁니다. FE는 `JWT_SECRET_BASE64`로 로컬 서명 검증하지 않으며, 쿠키의 회원 UUID와 토큰 `sub`·`exp`만 맞춥니다. 미디어 uploadGrant·TEMP 완료 쿠키 서명에는 `AUTH_SECRET`(없으면 `JWT_SECRET_BASE64`)을 씁니다. 소셜 목업 데모 세션은 `ALLOW_DEMO_AUTH=true`일 때만 켜지며, `NODE_ENV=production`에서는 발급·사용하지 않습니다. 비밀번호 찾기 실 reset은 회원 서비스 재설정 증표 검증 연동과 `FORGOT_PASSWORD_RESET_ENABLED=true`가 모두 갖춰진 뒤에만 호출합니다. `.env.example`을 복사해 로컬 값을 넣습니다. 이 값들은 서버에서만 읽고, 브라우저 번들에 넣지 않습니다. 개인키와 실제 Secret은 README에 적지 않습니다.

```
PRODUCT_API_URL=http://localhost:8000
USER_API_URL=http://localhost:8000
TRADE_API_URL=http://localhost:8000
PAYMENT_API_URL=http://localhost:8000
CHAT_API_URL=http://localhost:8000
NEXT_PUBLIC_CHAT_WS_URL=ws://localhost:8000/ws
PRODUCT_MEDIA_BASE_URL=
CHAT_MEDIA_BASE_URL=
ALLOW_DEMO_AUTH=true
AUTH_SECRET=
JWT_SECRET_BASE64=
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
AUTH_URL=http://localhost:3000
AWS_REGION=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
S3_BUCKET_NAME=
S3_UPLOAD_PREFIX=product
S3_CHAT_UPLOAD_PREFIX=chat
S3_PROFILE_UPLOAD_PREFIX=profile
GATEWAY_INTERNAL_TOKEN_SECRET=
```

정산 계좌 Stripe URL은 회원 서비스 `stripe.connect.return-url` / `refresh-url`에 둡니다(시크릿 키는 회원 서비스만). Dev 예: return `https://dev-frontend-user-lemon.vercel.app/mypage/accounts`, refresh `...?stripe=refresh`. Prod 예: return `https://www.respark.shop/mypage/accounts`, refresh `...?stripe=refresh`. 로컬은 `http://localhost:3000/mypage/accounts`와 `...?stripe=refresh`. 계좌 화면은 목록·상태를 조회하고, Stripe 복귀 직후이거나 등록이 미완료이거나 계좌가 `PENDING`이면 `POST .../payout-account/sync`를 호출합니다. `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`는 `next build` 시점에 번들에 들어가므로 배포 환경에서도 빌드 전에 넣습니다. `?stripe=refresh`면 온보딩 링크를 다시 요청합니다.

상품 서비스(`backend-product`)를 `8080`에서 실행하고, 메인 목록을 보려면 그 저장소의 `docs/dummy-data.sql`을 넣어 둡니다. 판매 등록·수정의 S3 → TEMP → `mediaUuids` 흐름과 기존 사진 유지/일부 삭제/신규 추가를 쓰려면 `feature/45-productUpdateMediaConfirm` 또는 `feature/47-productMediaTempDelete` 이상의 상품 서비스 버전이어야 합니다. 상품 서비스가 꺼져 있으면 메인은 목업 상품 대신 연결 실패 문구를 보여 줍니다.

회원 서비스(`backend-user`)는 상품 서비스와 포트가 겹치지 않게 `8081`에서 실행하거나, 로컬 스크립트 기본 주소 `18080`을 쓸 수 있습니다. 프론트 `.env`의 `USER_API_URL`은 Gateway `http://localhost:8000`입니다. Gateway가 회원 API를 해당 서비스로 라우팅합니다. 회원가입 약관, 인증번호, 가입, 이메일 로그인, Google 소셜 로그인·가입은 이 주소로 확인합니다. 이메일·소셜 로그인은 응답 헤더 `Authorization: Bearer` 토큰이 필요하므로 JWT 발급 설정이 켜져 있어야 합니다. Google 소셜은 회원 서비스 `GOOGLE_CLIENT_ID`(audience)와 프론트 `AUTH_GOOGLE_ID`·`AUTH_GOOGLE_SECRET`·`AUTH_URL`이 같아야 하며, Cloud Console 리디렉션 URI는 `{AUTH_URL}/api/auth/callback/google`입니다. **Google 소셜 배포 순서:** 회원 서비스 #32(소셜 로그인·가입)·`member-social-account` SQL·`GOOGLE_CLIENT_ID`(=프론트 `AUTH_GOOGLE_ID`)·Gateway의 `POST /api/v1/auth/social/login`·`/social/signup` 공개가 먼저입니다. 그 전에 `AUTH_GOOGLE_*`와 `GOOGLE_SOCIAL_AUTH_READY=true`로 버튼을 열면 401로 실패합니다. `idToken`은 Auth.js 암호화 JWT에만 두고 pending 쿠키에는 이메일·분기만 둡니다. `emailInputRequired`가 아니면 가입 요청에 Google 이메일만 보냅니다. 로그인에 성공하면 액세스 토큰과 회원 UUID를 HttpOnly 쿠키에 두고, 주문 조회 등 서버 액션은 쿠키의 회원 UUID와 Bearer 토큰을 씁니다. 토큰 서명 검증은 Gateway·백엔드가 하며, FE는 `JWT_SECRET_BASE64`로 로컬 서명 검증하지 않습니다. 세션 저장(`setAuthSession`)은 server-only 경로에서만 호출합니다. 회원 서비스가 꺼져 있거나 약관 조회가 실패하면 가입 화면은 그 메시지를 보여 줍니다. 인증번호 메일은 회원 서비스에 `MAIL_HOST`가 있을 때만 발송됩니다.

구매/배송 서비스(`backend-purchase-delivery`)는 `8082`에서 실행합니다(`SERVER_PORT=8082`). 주문 목록·상세·구매 확정·취소 사유·거래 취소·배송 조회·운송장 등록은 로그인 Access Token을 Gateway로 보내 호출합니다. Gateway가 토큰을 검증하고 `X-Member-UUID`·`X-Internal-Token`을 붙입니다. 유효한 로그인 토큰이 없으면 주문 API를 막습니다. 구매 확정은 body 없이 `POST /api/v1/orders/{tradeId}/confirm`, 취소는 `cancelReasonCode`와 선택 `cancelDetail`로 `POST /api/v1/orders/{tradeId}/cancel`을 호출합니다. 취소 사유는 `GET /api/v1/cancel-reasons`입니다. 배송 조회는 `GET /api/v1/orders/{tradeId}/shipments`이며, 운송장이 없으면 `SHIPMENT_NOT_FOUND`입니다. 판매자 운송장 등록은 `courierName`(최대 50자)과 `trackingNumber`(최대 64자)로 `POST /api/v1/orders/{tradeId}/shipments`를 호출하며, 판매자·`PAID`만 가능합니다. 구매/배송 서비스는 거래 `paymentStatus`가 `REFUNDED`일 때만 운송장 등록을 `TRADE_PAYMENT_REFUNDED`로 거절하고, `REFUND_PENDING`은 서버에서 막지 않습니다. 판매 상세는 구매자 환불 API를 읽지 않으므로 `REFUND_PENDING`이면 화면에서 운송장 등록을 숨깁니다. 주문 상세에서 결제 상세를 보강하려면 거래 상세 응답에 `paymentUuid`(또는 `paymentId`)가 있어야 합니다([backend-purchase-delivery#34](https://github.com/Spharos8th-SparkTeam/backend-purchase-delivery/issues/34)). `develop`에 필드가 없으면 결제 서비스 연동 전에 구매/배송 서비스 계약을 먼저 배포하고, 배포 후 구매자 주문 상세에서 UUID로 결제 금액·수단이 보이는지 확인합니다. 구매/배송 서비스가 꺼져 있으면 주문 화면에 연결 실패 문구를 보여 줍니다. 결제 환불은 Gateway `PAYMENT_API_URL`로 `POST/GET /api/v1/payments/{paymentUuid}/refund`를 호출하며, 로그인 Access Token만 보냅니다. 환불 사유는 필수이고 최대 500자입니다. 멱등 키는 요청 전에 만들어 재시도에 재사용하고, `READY` 복구는 최초 키와 사유를 그대로 보냅니다. 환불이 `FAILED`로 확정된 뒤에는 실패한 `refundUuid`마다 키를 한 번만 바꾸고, 새 시도를 보낸 뒤에는 그 키와 사유를 함께 유지합니다. `NEXT_PUBLIC_PAYMENT_REFUND_ENABLED`는 빌드 시점 값이며 기본값은 `false`입니다. 플래그가 `true`이면 주문 상세와 결제 성공 화면에서 `POST/GET /api/v1/payments/{paymentUuid}/refund`로 환불을 요청·조회합니다. 결제 서비스는 아직 거래 단계를 검증하지 않아 배송 중·구매확정 거래도 `SUCCEEDED`이면 환불될 수 있으므로, 운영에서는 기본값 `false`를 유지합니다. 환불 진행 중과 환불 완료 뒤에는 화면에서 구매 확정·운송장 등록을 숨깁니다. 판매 상세는 거래 `paymentStatus`가 `REFUND_PENDING`이거나 `REFUNDED`이면 운송장 등록을 숨깁니다. 환불 완료 후 구매 서비스는 `PAYMENT_REFUNDED`로 거래 `paymentStatus`만 `REFUNDED`로 바꾸고, 구매 확정·운송장 등록은 `TRADE_PAYMENT_REFUNDED`(409/4909)로 막습니다. 현재 서버는 `REFUND_PENDING`에서 운송장 등록을 거절하지 않습니다. 비동기 환불이 `SUCCEEDED`로 바뀌면 환불 완료 표시를 먼저 반영하고, 상세 재조회는 기존 조회가 담당하며, 거래 반영 대기의 조회 실패도 최대 횟수에 넣습니다.

```bash
npm run lint
npm run format
npm run build
npm run start
```

`.env` 파일은 Git에 올리지 않습니다. `.env.example`만 예시 값을 둡니다.

## 협업 및 Git 브랜치 전략

브랜치는 `main`, `develop`, `feature`만 사용합니다.

- `main`: 배포
- `develop`: 개발 통합
- `feature/{이슈번호}-{작업내용}`: 기능 작업. 예: `feature/1-mainPage`, `feature/3-sellPage`

이슈를 만든 뒤 그 번호로 브랜치를 만듭니다. 이슈 종류와 관계없이 작업 브랜치는 `feature`입니다. 화면 작업이 끝나면 `develop`으로 PR을 요청합니다. PR 승인과 머지는 사람이 합니다.
