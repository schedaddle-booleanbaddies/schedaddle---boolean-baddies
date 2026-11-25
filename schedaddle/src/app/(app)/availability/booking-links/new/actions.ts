"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSignedInName } from "@/lib/auth/display-user";
import { isValidSlug } from "@/lib/booking/slots";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-09 AC 1: create a booking link from the member's saved availability.
 *
 * Server actions can be called with a plain POST, so create_booking_link
 * (migration 011) checks the member token and every setting again.
 */

export type CreateBookingLinkResult =
  | { ok: false; message: string }
  | { ok: true; handle: string; slug: string; name: string; bufferMinutes: number; blockConflicts: boolean }
  | null;

/** Messages raised by migration 011 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "Save your availability before creating a booking link",
  "Link name must be",
  "The address can only use",
  "You already have a link at that address",
  "You can have at most 20 booking links",
  "Invalid booking link settings",
];

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function whole(formData: FormData, name: string): number | null {
  const value = Number(field(formData, name));
  return field(formData, name) !== "" && Number.isInteger(value) ? value : null;
}

export async function createBookingLink(
  _previous: CreateBookingLinkResult,
  formData: FormData,
): Promise<CreateBookingLinkResult> {
  const name = field(formData, "name");
  const slug = field(formData, "slug").toLowerCase();
  const duration = whole(formData, "duration");
  const buffer = whole(formData, "buffer");
  const maxPerDay = field(formData, "maxPerDay") === "none" ? null : whole(formData, "maxPerDay");
  const horizon = whole(formData, "horizon");
  // A checkbox sends "on" when checked and nothing when not.
  const blockConflicts = formData.get("blockConflicts") === "on";

  if (!name) return { ok: false, message: "Give the link a name." };
  if (!isValidSlug(slug)) {
    return { ok: false, message: "The address can only use lowercase letters, numbers and dashes." };
  }
  if (duration === null || buffer === null || horizon === null) {
    return { ok: false, message: "Choose a length, buffer and how far ahead people can book." };
  }

  const [user, hostName] = await Promise.all([getCurrentUser(), getSignedInName()]);
  const { data, error } = await getSupabase().rpc("create_booking_link", {
    // The link shows whoever is signed in; nobody signed in → the member's name (migration 012).
    p_host_name: hostName,
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
    p_slug: slug,
    p_name: name,
    p_duration_minutes: duration,
    p_buffer_minutes: buffer,
    p_max_per_day: maxPerDay,
    p_horizon_days: horizon,
    // PB-13 AC 4: hide times that clash with the host's shifts or calendar (migration 022).
    p_block_conflicts: blockConflicts,
  });

  if (error || !data) {
    const known = KNOWN_ERRORS.find((message) => error?.message.includes(message));
    if (!known) console.error("Failed to create booking link:", error);
    return { ok: false, message: known ? error!.message : "The link couldn't be created. Try again." };
  }

  revalidatePath("/availability");
  const created = data as { handle: string; slug: string };
  return { ok: true, handle: created.handle, slug: created.slug, name, bufferMinutes: buffer, blockConflicts };
}
