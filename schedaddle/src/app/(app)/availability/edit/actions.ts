"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import { validateWindows, windowsToRows, type Weekday, type WeeklyWindow } from "@/lib/availability/weekly";

/**
 * PB-02: save the signed-in member's weekly availability.
 *
 * Server actions can be called with a plain POST, so this doesn't trust the
 * form: it re-checks the windows, and save_my_availability checks them again
 * along with the member token (migration 006).
 */

export type SaveResult = { ok: false; message: string } | null;

/** Messages raised by migration 006 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "Availability windows overlap",
  "Too many availability windows",
  "Invalid availability window",
];

function readWindows(raw: FormDataEntryValue | null): WeeklyWindow[] | null {
  if (typeof raw !== "string") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;

  const windows: WeeklyWindow[] = [];
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) return null;
    const { weekday, startMinute, endMinute } = item as Record<string, unknown>;
    if (typeof weekday !== "number" || typeof startMinute !== "number" || typeof endMinute !== "number") {
      return null;
    }
    windows.push({ weekday: weekday as Weekday, startMinute, endMinute });
  }
  return windows;
}

export async function saveAvailability(_previous: SaveResult, formData: FormData): Promise<SaveResult> {
  const windows = readWindows(formData.get("windows"));
  if (!windows) return { ok: false, message: "That didn't save. Try again." };

  const invalid = validateWindows(windows);
  if (invalid) return { ok: false, message: invalid };

  const user = await getCurrentUser();
  const { error } = await getSupabase().rpc("save_my_availability", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
    p_windows: windowsToRows(windows),
  });

  if (error) {
    const known = KNOWN_ERRORS.find((text) => error.message.includes(text));
    if (!known) console.error("Saving availability failed:", error);
    return { ok: false, message: known ? `${error.message}.` : "That didn't save. Try again." };
  }

  redirect("/availability");
}
