import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TeamsScreen from "@/components/teams/TeamsScreen";
import { looksLikeId } from "@/lib/scheduling/schedule-data";

/**
 * Teams with Invite Members open over it (Figma "Invite Members"). PB-19
 * AC 1. Create Team comes here with ?created=1, and so does PB-21's Invite
 * Teammates on Create Poll.
 *
 * The page shows the team's invite code, so keep it out of search engines
 * and out of the Referer header.
 */
export const metadata: Metadata = {
  title: "Invite Members",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function InviteMembersPage({ params, searchParams }: PageProps<"/teams/[teamId]/invite">) {
  const [{ teamId }, { created }] = await Promise.all([params, searchParams]);
  if (!looksLikeId(teamId)) notFound();
  // PB-18: the user's own teams, real or demo; anyone else's team is a 404 (TeamsScreen).
  return <TeamsScreen teamId={teamId} invite={{ created: created === "1" }} />;
}
