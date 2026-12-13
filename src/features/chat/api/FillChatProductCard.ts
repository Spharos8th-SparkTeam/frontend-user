import "server-only";

import {
    fetchProductDetailBody,
    findProductCardsByIds,
    isProductApiRecord,
    readProductNumber,
    readProductSaleStatus,
    resolveProductMediaUrl,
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

function readDetailImageUrl(medias: unknown): string {
    if (!Array.isArray(medias)) {
        return "";
    }

    const sorted = [...medias].sort((left, right) => {
        const leftOrder =
            isProductApiRecord(left) && typeof left.sortOrder === "number" ? left.sortOrder : 0;
        const rightOrder =
            isProductApiRecord(right) && typeof right.sortOrder === "number" ? right.sortOrder : 0;

        return leftOrder - rightOrder;
    });

    for (const item of sorted) {
        if (!isProductApiRecord(item)) {
            continue;
        }

        const fileType = typeof item.fileType === "string" ? item.fileType.trim().toUpperCase() : "";

        if (fileType === "VIDEO") {
            continue;
        }

        const mediaUrl = typeof item.mediaUrl === "string" ? item.mediaUrl.trim() : "";
        const fileName = typeof item.fileName === "string" ? item.fileName.trim() : "";
        const imageUrl = resolveProductMediaUrl(mediaUrl || fileName);

        if (imageUrl !== "") {
            return imageUrl;
        }
    }

    return "";
}

function toFillFromDetail(body: unknown): ChatProductCardFill | undefined {
    if (!isProductApiRecord(body)) {
        return undefined;
    }

    const title = typeof body.title === "string" ? body.title.trim() : "";
    const price = readProductNumber(body.price);
    const saleStatus = readProductSaleStatus(body.status);

    if (title === "" || price === undefined || !saleStatus) {
        return undefined;
    }

    return {
        productTitle: title,
        productImageUrl: readDetailImageUrl(body.medias),
        productPrice: price,
        productStatus: saleStatus,
    };
}

async function readProductDetailCard(productId: string): Promise<ChatProductCardFill | undefined> {
    try {
        const body = await fetchProductDetailBody(productId);

        if (body === undefined) {
            return undefined;
        }

        return toFillFromDetail(body);
    } catch {
        return undefined;
    }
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

    const stillMissing = productIds.filter((productId) => !cards.has(productId));

    for (const productId of stillMissing) {
        // 목록에 없는 삭제 직전·조회 누락 상품만 상세로 보강한다. 상세 GET은 조회수를 1 올린다.
        const detail = await readProductDetailCard(productId);

        if (!detail) {
            continue;
        }

        cards.set(productId, detail);
    }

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
