import { NextResponse, type NextRequest } from "next/server";
import { calendarAuthorizationParams, signIn } from "@/auth";
import { getCalendarConnection } from "@/lib/calendar/calendar-access";

/**
 * GET /api/calendar/connect?next=/somewhere[&force=1]
 *
 * The calendar consent screen (PB-07). Sign-in buttons pass through here right
 * after sign-in, skipping it when the calendar is already connected. Connect
 * buttons add force=1 so a broken connection can be re-granted. Refusing on
 * the consent screen leaves the user signed in: Auth.js sends them to /login,
 * which forwards signed-in users on.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = searchParams.get("next");
  const force = searchParams.get("force") === "1";
  // Only same-site paths, so this can't be used to bounce people elsewhere.
  const redirectTo = next?.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  const connection = await getCalendarConnection();
  if (!connection) return NextResponse.redirect(new URL("/login", request.url));
  if (connection.connected && !force) return NextResponse.redirect(new URL(redirectTo, request.url));

  // Throws Next's redirect to the Google / Microsoft consent screen.
  await signIn(
    connection.provider,
    { redirectTo },
    calendarAuthorizationParams(connection.provider, connection.email),
  );
  return NextResponse.redirect(new URL(redirectTo, request.url));
}
