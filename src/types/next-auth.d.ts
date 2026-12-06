import "next-auth";
import "next-auth/jwt";

export type GoogleAuthSession = {
    providerUserId?: string;
    idToken?: string;
    email?: string;
};

declare module "next-auth" {
    interface Session {
        google?: GoogleAuthSession;
    }
}

declare module "next-auth/jwt" {
    interface JWT {
        googleProviderUserId?: string;
        googleIdToken?: string;
        googleEmail?: string;
    }
}
