"use server";

import { DateTime } from "luxon";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadMyTeam } from "@/lib/polls/poll-data";
import { describePollDates } from "@/lib/polls/polls";
import { looksLikeId } from "@/lib/scheduling/schedule-data";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-04 AC 1: create a poll and send it to teammates.
 *
 * Server actions can be called with a plain POST, so this re-reads the
 * team rather than trusting the page, and create_poll checks the member
 * token and that everyone asked is on the team (migration 007).
 */

export type CreatePollResult =
  | { ok: false; message: string }
  | {
      ok: true;
      eventId: string;
      organizerToken: string;
      teamName: string;
      asked: number;
      weekLabel: string;
      closesLabel: string;
    }
  | null;

/** Messages raised by migration 007 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "Poll name cannot be",
  "Invalid poll dates",
  "A poll can cover at most",
  "Invalid poll hours",
  "The deadline must be in the future",
  "Choose at least one person to ask",
  "A poll can ask at most",
  "Everyone asked must be on your team",
];

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function minutes(formData: FormData, name: string): number | null {
  const value = Number(field(formData, name));
  return field(formData, name) !== "" && Number.isInteger(value) ? value : null;
}

export async function createPoll(_previous: CreatePollResult, formData: FormData): Promise<CreatePollResult> {
  const myTeam = await loadMyTeam();
  if (!myTeam) return { ok: false, message: "Your team couldn't be loaded. Try again." };
  const zone = myTeam.team.timeZone;

  const title = field(formData, "title");
  if (!title) return { ok: false, message: "Give the poll a name." };

  const weekStart = DateTime.fromISO(field(formData, "week"), { zone });
  if (!weekStart.isValid) return { ok: false, message: "Pick the week to poll." };
  const startDate = weekStart.toISODate() ?? "";
  const endDate = weekStart.plus({ days: 6 }).toISODate() ?? "";

  const earliest = minutes(formData, "earliest");
  const latest = minutes(formData, "latest");
  if (earliest === null || latest === null || latest <= earliest) {
    return { ok: false, message: "The latest time has to be after the earliest time." };
  }

  const closesAt = DateTime.fromISO(`${field(formData, "closesOn")}T${field(formData, "closesAt")}`, { zone });
  if (!closesAt.isValid) return { ok: false, message: "Pick when the poll closes." };
  if (closesAt <= DateTime.now()) return { ok: false, message: "The deadline must be in the future." };

  const invitees = formData.getAll("invitee").filter((value): value is string => typeof value === "string");
  if (invitees.length === 0) return { ok: false, message: "Choose at least one person to ask." };
  if (!invitees.every(looksLikeId)) return { ok: false, message: "Pick people from the list." };

  const user = await getCurrentUser();
  const { data, error } = await getSupabase().rpc("create_poll", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
    p_title: title,
    p_start_date: startDate,
    p_end_date: endDate,
    p_earliest_minute: earliest,
    p_latest_minute: latest,
    p_closes_at: closesAt.toISO(),
    p_invitee_member_ids: invitees,
  });

  if (error || !data) {
    const known = error && KNOWN_ERRORS.find((text) => error.message.includes(text));
    if (!known) console.error("Creating poll failed:", error);
    return { ok: false, message: known && error ? `${error.message}.` : "The poll wasn't created. Try again." };
  }

  const created = data as { event_id: string; organizer_token: string };
  return {
    ok: true,
    eventId: created.event_id,
    organizerToken: created.organizer_token,
    teamName: myTeam.team.name,
    asked: new Set(invitees).size,
    weekLabel: `Week of ${weekStart.toFormat("d MMMM")} · ${describePollDates({
      startDate,
      endDate,
      earliestMinute: earliest,
      latestMinute: latest,
      timeZone: zone,
    })}`,
    closesLabel: closesAt.toFormat("cccc d MMMM 'at' h:mm a"),
  };
}
