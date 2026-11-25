import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import type { TeamRole } from "@/lib/teams/roles";
import { newestFirst, type Announcement } from "./announcements";

/**
 * Loads the signed-in member's team announcements (PB-17) through
 * get_team_announcements, which checks their member token (migrations 014,
 * 015 and 028).
 */

export type TeamAnnouncements = {
  team: { id: string; name: string; timeZone: string };
  announcements: Announcement[];
};

type AnnouncementsRow = {
  team: { id: string; name: string; time_zone: string };
  announcements: {
    id: string;
    title: string | null;
    body: string;
    second_language: string | null;
    second_body: string | null;
    author_name: string;
    author_role: TeamRole | null;
    created_at: string;
    // Added by migration 028; missing before it runs.
    edited_at?: string | null;
    mine?: boolean;
  }[];
};

/**
 * `limit` caps how many come back, e.g. 2 for the Dashboard card.
 * Null when they can't be loaded, so the page can say so instead of crashing.
 */
export async function loadTeamAnnouncements(limit?: number): Promise<TeamAnnouncements | null> {
  // New posts must show up when the page is reopened (AC 3), so never prerender.
  await connection();

  const user = await getCurrentUser();
  const { data, error } = await getSupabase().rpc("get_team_announcements", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
    p_limit: limit ?? null,
  });

  if (error || !data) {
    console.error("Failed to load announcements:", error);
    return null;
  }

  const row = data as AnnouncementsRow;
  return {
    team: { id: row.team.id, name: row.team.name, timeZone: row.team.time_zone },
    announcements: newestFirst(
      row.announcements.map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        second: a.second_language && a.second_body ? { language: a.second_language, body: a.second_body } : null,
        authorName: a.author_name,
        authorRole: a.author_role,
        createdAt: a.created_at,
        editedAt: a.edited_at ?? null,
        mine: a.mine === true,
      })),
    ),
  };
}
