import "server-only";

import {
    findProductCardsByIds,
    type HomeProduct,
} from "@/features/product/api/GetProductApi";
import { pickMergedProductPrice } from "@/features/chat/model/ChatProductCard";
import type { ChatRoom } from "@/features/chat/model/Chat";

type ChatProductCardFill = {
    productTitle: string;
    productImageUrl: string;
    productPrice: number;
    productStatus: string;
};

function hasProductId(room: ChatRoom): boolean {
    return room.productId.trim() !== "";
}

function toFillFromHomeProduct(product: HomeProduct): ChatProductCardFill {
    return {
        productTitle: product.title.trim(),
        productImageUrl: product.imageUrl.trim(),
        productPrice: product.price,
        productStatus: product.saleStatus,
    };
}

function applyProductCard(room: ChatRoom, card: ChatProductCardFill): ChatRoom {
    // 채팅 방 스냅샷은 생성 시점 값이라, 표시 카드는 현재 상품 값을 우선한다.
    return {
        ...room,
        productTitle: card.productTitle || room.productTitle,
        productImageUrl: card.productImageUrl || room.productImageUrl,
        productPrice: pickMergedProductPrice(card.productPrice, room.productPrice),
        productStatus: card.productStatus || room.productStatus,
    };
}

async function loadProductCards(productIds: string[]): Promise<Map<string, ChatProductCardFill>> {
    const cards = new Map<string, ChatProductCardFill>();

    if (productIds.length === 0) {
        return cards;
    }

    const listed = await findProductCardsByIds(productIds);

    for (const [productId, product] of listed) {
        cards.set(productId, toFillFromHomeProduct(product));
    }

    // 목록에 없으면 상세 GET으로 보강하지 않는다. 상세 조회는 조회수를 올리고, 방 스냅샷을 유지한다.
    return cards;
}

export async function fillChatRoomProductCard(room: ChatRoom): Promise<ChatRoom> {
    if (!hasProductId(room)) {
        return room;
    }

    const cards = await loadProductCards([room.productId.trim()]);
    const card = cards.get(room.productId.trim());

    return card ? applyProductCard(room, card) : room;
}

export async function fillChatRoomsProductCards(rooms: ChatRoom[]): Promise<ChatRoom[]> {
    const productIds = [
        ...new Set(rooms.filter(hasProductId).map((room) => room.productId.trim())),
    ];

    if (productIds.length === 0) {
        return rooms;
    }

    const cards = await loadProductCards(productIds);

    return rooms.map((room) => {
        const card = cards.get(room.productId.trim());

        return card ? applyProductCard(room, card) : room;
    });
}
