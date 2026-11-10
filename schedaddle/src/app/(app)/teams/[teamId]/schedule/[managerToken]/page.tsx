import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ScheduleScreen from "@/components/schedule/ScheduleScreen";
import { getMembershipFor, getMemberships } from "@/lib/auth/current-user";
import { looksLikeId } from "@/lib/scheduling/schedule-data";
import { loadScheduleLink } from "@/lib/teams/teams-data";
import { assignShift, createShift, decideSwap, deleteShift, publishWeek } from "./actions";

/**
 * PB-05 / PB-06 schedule through a shared manager link — how the demo team's
 * schedule is reached (migration 003). The link carries the token, so keep
 * it out of search engines and out of the Referer header.
 *
 * Signed-in admins and managers use /teams/<id>/schedule instead, so the
 * token stays on the server. If one opens a link to their own team's token
 * (an old bookmark from before this change), they're moved there.
 */
export const metadata: Metadata = {
  title: "Shift Schedule",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type ScheduleLinkPageProps = {
  params: Promise<{ teamId: string; managerToken: string }>;
  searchParams: Promise<{ week?: string | string[] }>;
};

export default async function ScheduleLinkPage({ params, searchParams }: ScheduleLinkPageProps) {
  const { teamId, managerToken } = await params;
  const { week: weekParam } = await searchParams;
  const week = typeof weekParam === "string" ? weekParam : undefined;

  if (looksLikeId(teamId)) {
    const [{ isDemo }, member] = await Promise.all([getMemberships(), getMembershipFor(teamId)]);
    if (!isDemo && member) {
      const link = await loadScheduleLink(member);
      if (link.ok && link.managerToken === managerToken) {
        redirect(`/teams/${teamId}/schedule${week ? `?week=${encodeURIComponent(week)}` : ""}`);
      }
    }
  }

  return (
    <ScheduleScreen
      teamId={teamId}
      managerToken={managerToken}
      week={week}
      basePath={`/teams/${teamId}/schedule/${managerToken}`}
      actions={{
        createShift: createShift.bind(null, teamId, managerToken),
        assignShift: assignShift.bind(null, teamId, managerToken),
        deleteShift: deleteShift.bind(null, teamId, managerToken),
        publishWeek: publishWeek.bind(null, teamId, managerToken),
        decideSwap: decideSwap.bind(null, teamId, managerToken),
      }}
    />
  );
}
