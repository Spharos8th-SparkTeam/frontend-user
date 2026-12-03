import { isRecord, readUuidString } from "@/features/auth/api/UserApiClient";

export type MemberProfileDto = {
    userId: string;
    email: string;
    nickname: string;
    profileImageKey?: string;
    preferredLanguage: string;
    status: string;
    emailVerifiedAt?: string;
};

export function toMemberProfileDto(value: unknown): MemberProfileDto | undefined {
    if (!isRecord(value)) {
        return undefined;
    }

    const userId = readUuidString(value.userId);

    if (!userId) {
        return undefined;
    }

    const email =
        typeof value.email === "string" && value.email.trim() !== ""
            ? value.email.trim()
            : undefined;
    const nickname =
        typeof value.nickname === "string" && value.nickname.trim() !== ""
            ? value.nickname.trim()
            : undefined;
    const preferredLanguage =
        typeof value.preferredLanguage === "string" && value.preferredLanguage.trim() !== ""
            ? value.preferredLanguage.trim()
            : undefined;
    const status =
        typeof value.status === "string" && value.status.trim() !== ""
            ? value.status.trim()
            : undefined;

    if (!email || !nickname || !preferredLanguage || !status) {
        return undefined;
    }

    const profileImageKey =
        typeof value.profileImageKey === "string" && value.profileImageKey.trim() !== ""
            ? value.profileImageKey.trim()
            : undefined;
    const emailVerifiedAt =
        typeof value.emailVerifiedAt === "string" && value.emailVerifiedAt.trim() !== ""
            ? value.emailVerifiedAt.trim()
            : undefined;

    return {
        userId,
        email,
        nickname,
        profileImageKey,
        preferredLanguage,
        status,
        emailVerifiedAt,
    };
}
