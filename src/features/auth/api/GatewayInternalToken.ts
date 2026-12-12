import { SignJWT } from "jose";

// backend-chat / backend-payment / backend-product / backend-purchase-delivery LoginMember 로컬 기본값과 같다.
const LOCAL_INTERNAL_SECRET_BASE64 = "ZmVkY2JhOTg3NjU0MzIxMGZlZGNiYTk4NzY1NDMyMTA=";
const INTERNAL_TOKEN_TTL_SECONDS = 60;
const INTERNAL_TOKEN_MIN_BYTES = 32;

function isStandardBase64(value: string): boolean {
    if (value.length === 0 || /\s/.test(value)) {
        return false;
    }

    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
        return false;
    }

    if (value.includes("=")) {
        return value.length % 4 === 0;
    }

    return value.length % 4 !== 1;
}

function readInternalTokenSecretKey(): Uint8Array {
    const configured = process.env.GATEWAY_INTERNAL_TOKEN_SECRET?.trim();
    const value =
        configured && configured !== ""
            ? configured
            : process.env.NODE_ENV === "production"
              ? ""
              : LOCAL_INTERNAL_SECRET_BASE64;

    if (!value) {
        throw new Error("GATEWAY_INTERNAL_TOKEN_SECRET이 없습니다.");
    }

    if (!isStandardBase64(value)) {
        throw new Error("GATEWAY_INTERNAL_TOKEN_SECRET 형식이 올바르지 않습니다.");
    }

    const decoded = Buffer.from(value, "base64");

    if (decoded.length < INTERNAL_TOKEN_MIN_BYTES) {
        throw new Error("GATEWAY_INTERNAL_TOKEN_SECRET이 너무 짧습니다.");
    }

    return new Uint8Array(decoded);
}

// Gateway가 발급하는 X-Internal-Token과 같은 형태다. 로컬에서 서비스 URL 직접 호출용.
export async function issueGatewayInternalToken(memberId: string): Promise<string> {
    const trimmedMemberId = memberId.trim();

    if (trimmedMemberId === "") {
        throw new Error("회원 UUID가 없습니다.");
    }

    return new SignJWT({ memberId: trimmedMemberId })
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(trimmedMemberId)
        .setJti(crypto.randomUUID())
        .setIssuedAt()
        .setExpirationTime(`${INTERNAL_TOKEN_TTL_SECONDS}s`)
        .sign(readInternalTokenSecretKey());
}
