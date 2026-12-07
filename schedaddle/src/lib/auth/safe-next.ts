/**
 * Where to send someone after signing in or up: a page on this site only,
 * so a link like /signup?next=https://evil.example can't bounce people
 * elsewhere. "//host" and "/\host" are treated by browsers as other sites,
 * so they're refused too.
 */
export function safeNext(next: unknown, fallback = "/dashboard"): string {
  if (typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}
