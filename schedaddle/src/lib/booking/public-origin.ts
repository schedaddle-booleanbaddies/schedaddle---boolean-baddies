import { headers } from "next/headers";

/**
 * The site's own address, e.g. "https://schedaddle.app" or
 * "http://localhost:3000", so booking links show and copy the real URL
 * wherever the app is running.
 */
export async function publicOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocol}://${host}`;
}
