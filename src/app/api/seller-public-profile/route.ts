import { resolveMemberProfileImageUrl } from "@/features/mypage/api/ResolveMemberProfileImageUrl";
import { readSellerPublicProfile } from "@/features/product/api/SellerPublicProfileStore";
import { resolveSellerId } from "@/features/product/model/Seller";

// 공개 상점 프로필 조회. 클라이언트 useEffect에서 서버 액션 대신 호출한다.
// (서버 액션 읽기는 완료 시 페이지 갱신을 유발해 무한 루프가 난다.)
export async function GET(request: Request) {
    const sellerId = new URL(request.url).searchParams.get("sellerId")?.trim() ?? "";

    if (sellerId === "") {
        return Response.json({ message: "sellerId가 필요해요." }, { status: 400 });
    }

    const profile = readSellerPublicProfile(resolveSellerId(sellerId));

    if (!profile) {
        return Response.json({}, { status: 200 });
    }

    return Response.json(
        {
            name: profile.name,
            // 저장된 object key·unsigned URL은 조회 때 Presigned GET으로 바꾼다.
            imageUrl: await resolveMemberProfileImageUrl(profile.imageUrl),
        },
        { status: 200 },
    );
}
