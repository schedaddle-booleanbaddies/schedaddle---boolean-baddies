import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";

/**
 * Auth.js (NextAuth v5) setup — Sign Up / Log In with Google.
 *
 * Reads AUTH_SECRET, AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET from the
 * environment (see .env.example).
 *
 * Sessions live in an encrypted cookie (JWT), so there is no users table yet.
 * Storing accounts in Supabase comes with PB-07, which also needs the Google
 * calendar tokens saved; roles come with PB-18.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google, MicrosoftEntraID],
  pages: {
    signIn: "/login",
    error: "/login",
  },
});
