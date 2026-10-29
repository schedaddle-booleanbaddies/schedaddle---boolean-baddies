import { headers } from "next/headers";
import { getToken, type JWT } from "next-auth/jwt";

/**
 * The encrypted session cookie, decoded on the server, or null when nobody is
 * signed in. It holds what the jwt callback in src/auth.ts stored: the
 * calendar tokens (PB-07) and the account ID (PB-18), none of which the
 * browser can read. Only import this file from server code.
 */
export async function readSessionJwt(): Promise<JWT | null> {
  const requestHeaders = await headers();
  return getToken({
    req: { headers: requestHeaders },
    secret: process.env.AUTH_SECRET,
    secureCookie: requestHeaders.get("x-forwarded-proto") === "https",
  });
}
