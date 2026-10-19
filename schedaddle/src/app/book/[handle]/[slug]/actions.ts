"use server";

import { redirect } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-09 AC 3: a visitor books a slot, no account needed. book_slot
 * (migration 011) re-checks the slot is still free, so two visitors can't
 * take the same time. On success the visitor goes to the confirmation page.
 */

export type BookSlotResult = { ok: false; message: string } | null;

/** Messages raised by migration 011 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "That time is no longer available",
  "Enter your name",
  "Enter a valid email address",
  "Booking link not found",
];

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
