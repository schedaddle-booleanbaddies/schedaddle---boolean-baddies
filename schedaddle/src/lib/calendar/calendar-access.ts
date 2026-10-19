import { headers } from "next/headers";
import { getToken } from "next-auth/jwt";
import { MICROSOFT_CALENDAR_SCOPE, type SignInProvider } from "@/auth";

export type CalendarProvider = SignInProvider;

export type CalendarAccess = { provider: CalendarProvider; accessToken: string };

/** Who is signed in, and whether they've let Schedaddle read their calendar. */
export type CalendarConnection = { provider: CalendarProvider; email: string | null; connected: boolean };

type SessionToken = {
  provider: CalendarProvider;
  email: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number;
  scope: string;
};

/** The encrypted session cookie, decoded on the server. Only import this file from server code. */
async function readSessionToken(): Promise<SessionToken | null> {
  const requestHeaders = await headers();
  const token = await getToken({
    req: { headers: requestHeaders },
    secret: process.env.AUTH_SECRET,
    secureCookie: requestHeaders.get("x-forwarded-proto") === "https",
  });

  const provider = token?.provider;
  if (provider !== "google" && provider !== "microsoft-entra-id") return null;

  const text = (value: unknown) => (typeof value === "string" ? value : null);
  return {
    provider,
    email: text(token?.email),
    accessToken: text(token?.accessToken),
    refreshToken: text(token?.refreshToken),
    expiresAt: typeof token?.expiresAt === "number" ? token.expiresAt : 0,
    scope: text(token?.scope) ?? "",
  };
}

function grantsCalendar(token: SessionToken): boolean {
  return token.provider === "google"
    ? token.scope.includes("calendar.readonly")
    : /calendars\.read/i.test(token.scope);
}

function isFresh(token: SessionToken): boolean {
  return token.expiresAt * 1000 > Date.now() + 60_000;
}

/** Null when nobody is signed in (or they signed in before Google/Microsoft sign-in existed). */
export async function getCalendarConnection(): Promise<CalendarConnection | null> {
  const token = await readSessionToken();
  if (!token) return null;

  const connected =
    grantsCalendar(token) && Boolean(token.accessToken) && (isFresh(token) || Boolean(token.refreshToken));
  return { provider: token.provider, email: token.email, connected };
}

/**
 * The signed-in user's calendar access token, or null when the calendar isn't
 * connected.
 *
 * Access tokens last about an hour. Auth.js can't rewrite the cookie while a
 * page renders, so an expired token is refreshed here for this request only;
 * the refresh token in the cookie stays valid, so the next visit does the same.
 */
export async function getCalendarAccess(): Promise<CalendarAccess | null> {
  const token = await readSessionToken();
  if (!token || !grantsCalendar(token) || !token.accessToken) return null;

  const { provider } = token;
  if (isFresh(token)) return { provider, accessToken: token.accessToken };

  if (!token.refreshToken) return null;
  const accessToken = await refreshAccessToken(provider, token.refreshToken);
  return accessToken ? { provider, accessToken } : null;
}

async function refreshAccessToken(provider: CalendarProvider, refreshToken: string): Promise<string | null> {
  const request: { url: string; body: Record<string, string> } =
    provider === "google"
      ? {
          url: "https://oauth2.googleapis.com/token",
          body: {
            client_id: process.env.AUTH_GOOGLE_ID ?? "",
            client_secret: process.env.AUTH_GOOGLE_SECRET ?? "",
          },
        }
      : {
          // ".../<tenant>/v2.0" → ".../<tenant>/oauth2/v2.0/token"
          url: (process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER ?? "").replace(/\/v2\.0\/?$/, "/oauth2/v2.0/token"),
          body: {
            client_id: process.env.AUTH_MICROSOFT_ENTRA_ID_ID ?? "",
            client_secret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET ?? "",
            scope: MICROSOFT_CALENDAR_SCOPE,
          },
        };

  const response = await fetch(request.url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...request.body, grant_type: "refresh_token", refresh_token: refreshToken }),
    cache: "no-store",
  });
  if (!response.ok) return null;

  const json = (await response.json()) as { access_token?: unknown };
  return typeof json.access_token === "string" ? json.access_token : null;
}
