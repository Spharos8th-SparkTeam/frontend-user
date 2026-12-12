import { resolveSellerProfileDisplayImageUrl } from "@/features/mypage/api/ResolveMemberProfileImageUrl";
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
                    // API 사진을 우선하고, 키가 없거나 표시 URL이 없을 때만 로컬 사진으로 폴백한다.
                    imageUrl: await resolveSellerProfileDisplayImageUrl(
                        apiResult.profile.imageUrl || localProfile?.imageUrl,
                    ),
                },
                { status: 200 },
            );
        }

        // 정지·탈퇴·없음 404는 로컬 프로필이 있어도 공개하지 않는다.
        if (apiResult.reason === "not_found") {
            return Response.json({ message: apiResult.message }, { status: 404 });
        }
    }

    if (!localProfile) {
        return Response.json({}, { status: 200 });
    }

    return Response.json(
        {
            name: localProfile.name,
            imageUrl: await resolveSellerProfileDisplayImageUrl(localProfile.imageUrl),
        },
        { status: 200 },
    );
}
