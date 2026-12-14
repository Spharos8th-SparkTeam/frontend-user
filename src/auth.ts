import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { readAuthSecureCookies } from "@/features/auth/api/AuthSecureCookies";

export const { handlers, auth, signIn, signOut } = NextAuth({
    providers: [
        Google({
            authorization: {
                params: {
                    prompt: "consent",
                    access_type: "offline",
                    response_type: "code",
                    scope: "openid email profile",
                },
            },
        }),
    ],
    session: {
        strategy: "jwt",
        maxAge: 10 * 60,
    },
    // getToken(secureCookie)와 같은 기준으로 세션 쿠키 이름을 맞춘다.
    useSecureCookies: readAuthSecureCookies(),
    trustHost: true,
    callbacks: {
        async jwt({ token, account, profile }) {
            if (account?.provider === "google") {
                // idToken은 암호화된 JWT에만 두고, session 콜백으로는 내보내지 않는다.
                token.googleProviderUserId = account.providerAccountId;
                token.googleIdToken =
                    typeof account.id_token === "string" ? account.id_token : undefined;
                token.googleEmail =
                    typeof profile?.email === "string" ? profile.email : undefined;
            }

            return token;
        },
        async session({ session, token }) {
            session.google = {
                providerUserId:
                    typeof token.googleProviderUserId === "string"
                        ? token.googleProviderUserId
                        : undefined,
                email: typeof token.googleEmail === "string" ? token.googleEmail : undefined,
            };

            return session;
        },
    },
});
