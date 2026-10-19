import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";

/**
 * The sidebar's Shift Swap link. Swap pages live behind each member's
 * private link (PB-06, migration 004), so this sends the signed-in member to
 * theirs. Until login exists that's the stand-in user from getCurrentUser.
 */
export default async function ShiftSwapIndex() {
  // Who's signed in is per request once login lands, so never prerender this.
  await connection();
  const user = await getCurrentUser();
  redirect(`/shift-swap/${user.memberToken}`);
}
