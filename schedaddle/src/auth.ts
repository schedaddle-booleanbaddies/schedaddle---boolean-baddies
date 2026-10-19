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
  // Both ask for read-only calendar access at sign-in (PB-07), and always
  // let the user pick which account to use.
  providers: [
    Google({
      authorization: {
        params: {
          scope: "openid email profile https://www.googleapis.com/auth/calendar.readonly",
          prompt: "select_account consent",
          access_type: "offline",
        },
      },
    }),
    MicrosoftEntraID({
      authorization: {
        params: {
          scope: "openid profile email User.Read Calendars.Read offline_access",
          prompt: "select_account",
        },
      },
    }),
  ],
  pages: {
    signIn: "/login",
    error: "/login",
  },
});
