"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-09 AC 3: a visitor books a slot, no account needed. book_slot
 * (migrations 011, 022, 026) re-checks the slot is still free, so two
 * visitors can't take the same time, and limits how many bookings a link
 * and a guest email can make. On success the visitor goes to the
 * confirmation page.
 *
 * The page is public, so this also limits booking attempts per visitor
 * (by IP address, per server instance) before anything reaches the database.
 */

export type BookSlotResult = { ok: false; message: string } | null;

/** Messages raised by migration 011 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "That time is no longer available",
  "Enter your name",
  "Enter a valid email address",
  "Booking link not found",
  "This link is getting a lot of bookings right now. Try again later",
  "You already have several bookings with this host today",
];

/** Booking attempts allowed per visitor per window. */
const ATTEMPT_LIMIT = 10;
const ATTEMPT_WINDOW_MS = 10 * 60_000;
const recentAttempts = new Map<string, number[]>();

/** True if this visitor may try to book now, recording the attempt. */
function underAttemptLimit(visitor: string, now = Date.now()): boolean {
  const recent = (recentAttempts.get(visitor) ?? []).filter((at) => now - at < ATTEMPT_WINDOW_MS);
  const allowed = recent.length < ATTEMPT_LIMIT;
  if (allowed) recent.push(now);
  recentAttempts.set(visitor, recent);
  // Keep the map from growing without bound on a long-running server.
  if (recentAttempts.size > 10_000) recentAttempts.clear();
  return allowed;
}

/** The visitor's IP address as the proxy reports it, or "unknown". */
async function visitorKey(): Promise<string> {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "unknown";
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function bookSlot(_previous: BookSlotResult, formData: FormData): Promise<BookSlotResult> {
  const handle = field(formData, "handle");
  const slug = field(formData, "slug");
  const startsAt = field(formData, "startsAt");
  const name = field(formData, "name");
  const email = field(formData, "email");

  if (!startsAt || Number.isNaN(Date.parse(startsAt))) return { ok: false, message: "Pick a time first." };
  if (!name) return { ok: false, message: "Enter your name." };
  if (!email) return { ok: false, message: "Enter your email." };
  if (!underAttemptLimit(await visitorKey())) {
    return { ok: false, message: "That's a lot of booking attempts. Wait a few minutes and try again." };
  }

  const { data, error } = await getSupabase().rpc("book_slot", {
    p_handle: handle,
    p_slug: slug,
    p_starts_at: startsAt,
    p_guest_name: name,
    p_guest_email: email,
  });

  if (error || !data) {
    const known = KNOWN_ERRORS.find((message) => error?.message.includes(message));
    if (!known) console.error("Failed to book slot:", error);
    return {
      ok: false,
      message:
        known === "That time is no longer available"
          ? "Someone just took that time. Pick another one."
          : known
            ? `${known}.`
            : "The booking didn't go through. Try again.",
    };
  }

  const booking = data as { id: string };
  redirect(`/book/${handle}/${slug}/confirmed/${booking.id}`);
}
