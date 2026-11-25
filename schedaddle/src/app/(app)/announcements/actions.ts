"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { announcementProblem, type LanguageCode } from "@/lib/announcements/announcements";
import { canAutoTranslate, translateAnnouncement } from "@/lib/announcements/translate-server";
import { translationProblem, type TranslateResult } from "@/lib/announcements/translation";
import { getMembershipFor } from "@/lib/auth/current-user";
import { getSignedInName } from "@/lib/auth/display-user";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-17: post, edit and delete announcements on the team the screen was
 * opened for.
 *
 * The page binds that team, so switching team in another tab in between
 * can't send the change to a different team than the screen named (the same
 * way PB-18's changeRole works). The member is looked up for that team here.
 *
 * Server actions can be called with a plain POST, so the draft is checked
 * again here (AC 4), and the database functions (migrations 014, 015 and
 * 028) check the member token, the message and who wrote the post once more.
 */

export type PostAnnouncementResult = { ok: false; message: string } | null;

/** Messages raised by migrations 014, 015 and 028 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "Write a message before posting",
  "Messages can be up to 2000 characters",
  "Titles can be up to 120 characters",
  "Add the second-language message, or turn the second language off",
  "Choose a language from the list",
  "You're posting too quickly",
  "You can only edit your own announcements",
  "You can only delete your own announcements",
];

const NOT_ON_TEAM = "You're not on this team any more. Refresh the page.";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** The title, message and second language from the compose form, or the first problem with them. */
function readDraft(formData: FormData) {
  const title = field(formData, "title");
  const body = field(formData, "body");
  // The second-language fields only count while that switch is on.
  const second =
    field(formData, "secondOn") === "on"
      ? { language: field(formData, "secondLanguage"), body: field(formData, "secondBody") }
      : null;
  return { title, body, second, problem: announcementProblem(title, body, second) };
}

/** The database's own message when it's one of KNOWN_ERRORS, otherwise `fallback`. */
function failure(error: { message: string }, fallback: string): PostAnnouncementResult {
  const known = KNOWN_ERRORS.find((message) => error.message.includes(message));
  if (!known) console.error("Announcement change failed:", error);
  return { ok: false, message: known ? `${error.message}.` : fallback };
}

function backToFeed(): never {
  revalidatePath("/announcements");
  revalidatePath("/dashboard");
  redirect("/announcements");
}

/** AC 1: post a new announcement. */
export async function postAnnouncement(
  teamId: string,
  _previous: PostAnnouncementResult,
  formData: FormData,
): Promise<PostAnnouncementResult> {
  const { title, body, second, problem } = readDraft(formData);
  if (problem) return { ok: false, message: problem };

  const [me, authorName] = await Promise.all([getMembershipFor(teamId), getSignedInName()]);
  if (!me) return { ok: false, message: NOT_ON_TEAM };
  const { error } = await getSupabase().rpc("post_team_announcement", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
    p_title: title.trim() || null,
    p_body: body.trim(),
    // The post shows whoever is signed in; nobody signed in → the member's name.
    p_author_name: authorName,
    // Only sent when used, so plain posts still work on a database without 015.
    ...(second && { p_second_language: second.language, p_second_body: second.body.trim() }),
  });

  if (error) return failure(error, "Your announcement didn't post. Try again.");
  backToFeed();
}

/** Change the title, message or second language of the member's own post. */
export async function editAnnouncement(
  teamId: string,
  announcementId: string,
  _previous: PostAnnouncementResult,
  formData: FormData,
): Promise<PostAnnouncementResult> {
  const { title, body, second, problem } = readDraft(formData);
  if (problem) return { ok: false, message: problem };

  const me = await getMembershipFor(teamId);
  if (!me) return { ok: false, message: NOT_ON_TEAM };
  const { error } = await getSupabase().rpc("edit_team_announcement", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
    p_announcement_id: announcementId,
    p_title: title.trim() || null,
    p_body: body.trim(),
    p_second_language: second?.language ?? null,
    p_second_body: second ? second.body.trim() : null,
  });

  if (error) return failure(error, "Your changes didn't save. Try again.");
  backToFeed();
}

/** Delete the member's own post. */
export async function deleteAnnouncement(teamId: string, announcementId: string): Promise<PostAnnouncementResult> {
  const me = await getMembershipFor(teamId);
  if (!me) return { ok: false, message: NOT_ON_TEAM };
  const { error } = await getSupabase().rpc("delete_team_announcement", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
    p_announcement_id: announcementId,
  });

  if (error) return failure(error, "Your announcement wasn't deleted. Try again.");
  backToFeed();
}

/** Translations allowed per member per window: each one is a paid API call. */
const TRANSLATE_LIMIT = 10;
const TRANSLATE_WINDOW_MS = 10 * 60_000;
const recentTranslations = new Map<string, number[]>();

/** True if this member may translate now, recording the attempt. Per server instance. */
function underTranslateLimit(memberId: string, now = Date.now()): boolean {
  const recent = (recentTranslations.get(memberId) ?? []).filter((at) => now - at < TRANSLATE_WINDOW_MS);
  if (recent.length >= TRANSLATE_LIMIT) {
    recentTranslations.set(memberId, recent);
    return false;
  }
  recent.push(now);
  recentTranslations.set(memberId, recent);
  return true;
}

/**
 * PB-17 Auto-translate: the English message in another language, for the
 * author to check and edit before posting. Nothing is saved here.
 *
 * Bound to the team the dialog was opened for, like postAnnouncement, so only
 * members of that team can use it, and checked again here: the browser
 * can call this with anything.
 */
export async function autoTranslate(teamId: string, english: unknown, language: unknown): Promise<TranslateResult> {
  if (typeof english !== "string" || typeof language !== "string") {
    return { ok: false, message: "The translation didn't work. Try again." };
  }
  const problem = translationProblem(english, language);
  if (problem) return { ok: false, message: problem };
  if (!canAutoTranslate()) return { ok: false, message: "Auto-translate isn't set up yet." };

  const me = await getMembershipFor(teamId);
  if (!me) return { ok: false, message: "You're not on this team any more. Refresh the page." };
  if (!underTranslateLimit(me.memberId)) {
    return { ok: false, message: "That's a lot of translations. Wait a few minutes and try again." };
  }

  return translateAnnouncement(english, language as LanguageCode);
}
