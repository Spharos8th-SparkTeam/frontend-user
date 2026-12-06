import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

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
    trustHost: true,
    callbacks: {
        async jwt({ token, account, profile }) {
            if (account?.provider === "google") {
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
                idToken:
                    typeof token.googleIdToken === "string" ? token.googleIdToken : undefined,
                email: typeof token.googleEmail === "string" ? token.googleEmail : undefined,
            };

            return session;
        },
    },
});
