import { fetchPublicSellerProfile } from "@/features/product/api/GetPublicSellerProfile";
import { readSellerPublicProfile } from "@/features/product/api/SellerPublicProfileStore";
import { isMemberSellerId, resolveSellerId } from "@/features/product/model/Seller";

// 공개 상점 프로필 조회. 클라이언트 useEffect에서 서버 액션 대신 호출한다.
// 회원 UUID면 USER 공개 프로필 API를 쓰고, 없거나 실패하면 로컬 저장 프로필로 폴백한다.
export async function GET(request: Request) {
    const sellerId = new URL(request.url).searchParams.get("sellerId")?.trim() ?? "";

    if (sellerId === "") {
        return Response.json({ message: "sellerId가 필요해요." }, { status: 400 });
    }

    const resolvedId = resolveSellerId(sellerId);
    const localProfile = readSellerPublicProfile(resolvedId);

    if (isMemberSellerId(resolvedId)) {
        const apiResult = await fetchPublicSellerProfile(resolvedId);

        if (apiResult.ok) {
            return Response.json(
                {
                    name: apiResult.profile.nickname,
                    // 서버에서 키를 표시 URL로 바꾼 값을 쓰고, 없으면 로컬 상점 사진으로 폴백한다.
                    imageUrl: apiResult.profile.imageUrl || localProfile?.imageUrl,
                },
                { status: 200 },
            );
        }

        if (apiResult.reason === "not_found" && !localProfile) {
            return Response.json({ message: apiResult.message }, { status: 404 });
        }
    }

    if (!localProfile) {
        return Response.json({}, { status: 200 });
    }

    return Response.json(localProfile, { status: 200 });
}
