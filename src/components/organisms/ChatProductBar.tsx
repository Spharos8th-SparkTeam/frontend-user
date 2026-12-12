import NextImage from "next/image";
import Link from "next/link";
import { Button } from "@/components/atoms/Button";
import { CHAT_ROLE, type ChatRoom } from "@/features/chat/model/Chat";
import { formatUsd } from "@/features/product/model/Product";

type ChatProductBarProps = {
    room: ChatRoom;
    purchaseRequesting?: boolean;
    onPurchaseRequest?: () => void;
};

export function ChatProductBar({
    room,
    purchaseRequesting = false,
    onPurchaseRequest,
}: ChatProductBarProps) {
    const canPurchase =
        room.myRole === CHAT_ROLE.BUYER &&
        room.productStatus !== "판매완료" &&
        Boolean(onPurchaseRequest);

    return (
        <div className="flex items-center gap-3 rounded-2xl border border-clay-line bg-white/90 shadow-clay-sm px-3 py-3">
            <Link
                href={`/products/${room.productId}`}
                className="flex min-w-0 flex-1 items-center gap-3"
            >
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[10px] bg-[#FFF0E8]">
                    {room.productImageUrl ? (
                        <NextImage
                            src={room.productImageUrl}
                            alt={room.productTitle}
                            fill
                            sizes="48px"
                            className="object-cover"
                        />
                    ) : null}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#29264B]">
                        {room.productTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-[#6B678A]">
                        {formatUsd(room.productPrice)} · {room.productStatus}
                    </p>
                </div>
            </Link>
            {canPurchase ? (
                <Button
                    variant="accent"
                    className="shrink-0 text-xs"
                    disabled={purchaseRequesting}
                    onClick={onPurchaseRequest}
                >
                    {purchaseRequesting ? "신청 중" : "구매신청하기"}
                </Button>
            ) : null}
        </div>
    );
}
