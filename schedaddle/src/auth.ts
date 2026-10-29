import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";

/**
 * Signing in only asks for name and email, so refusing calendar access can
 * never block sign-in. Calendar access is a second consent screen that
 * /api/calendar/connect asks for straight after sign-in, and again whenever
 * the user clicks Connect (PB-07).
 */
const GOOGLE_SIGN_IN_SCOPE = "openid email profile";
const GOOGLE_CALENDAR_SCOPE = `${GOOGLE_SIGN_IN_SCOPE} https://www.googleapis.com/auth/calendar.readonly`;
const MICROSOFT_SIGN_IN_SCOPE = "openid profile email User.Read offline_access";
export const MICROSOFT_CALENDAR_SCOPE = `${MICROSOFT_SIGN_IN_SCOPE} Calendars.Read`;

export type SignInProvider = "google" | "microsoft-entra-id";

/** Extra authorization params for the calendar consent screen. */
export function calendarAuthorizationParams(
  provider: SignInProvider,
  email: string | null,
): Record<string, string> {
  const hint: Record<string, string> = email ? { login_hint: email } : {};
  return provider === "google"
    ? {
        scope: GOOGLE_CALENDAR_SCOPE,
        include_granted_scopes: "true",
        access_type: "offline",
        // Google only hands out a refresh token on a consent screen.
        prompt: "consent",
        ...hint,
      }
    : { scope: MICROSOFT_CALENDAR_SCOPE, ...hint };
}

/**
 * Auth.js (NextAuth v5) setup — Sign Up / Log In with Google or Microsoft.
 *
 * Reads AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET and the
 * AUTH_MICROSOFT_ENTRA_ID_* values from the environment (see .env.example).
 *
 * Sessions live in an encrypted cookie (JWT), so there is no users table yet.
 * The calendar tokens ride in that cookie too; they are never copied into the
 * session, so the browser can't read them. lib/calendar/calendar-access.ts
 * reads them on the server. The account ID rides there too: the provider's
 * own ID for the account, the same on every sign-in. lib/auth/account.ts
 * turns it into the key that links the account to its team memberships
 * (PB-18).
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      authorization: {
        params: { scope: GOOGLE_SIGN_IN_SCOPE, access_type: "offline", include_granted_scopes: "true" },
      },
    }),
    MicrosoftEntraID({
      authorization: { params: { scope: MICROSOFT_SIGN_IN_SCOPE } },
    }),
  ],
  callbacks: {
    jwt({ token, account }) {
      // `account` is only set on a sign-in (or calendar consent) request.
      if (account) {
        // Google skips the refresh token when consent isn't shown; keep the old one.
        const sameProvider = token.provider === account.provider;
        token.refreshToken = account.refresh_token ?? (sameProvider ? token.refreshToken : undefined);
        token.provider = account.provider;
        token.accessToken = account.access_token;
        token.expiresAt = account.expires_at;
        token.scope = account.scope;
        // token.sub is new on every sign-in; the provider's own ID isn't.
        token.accountId = `${account.provider}:${account.providerAccountId}`;
      }
      return token;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
});
