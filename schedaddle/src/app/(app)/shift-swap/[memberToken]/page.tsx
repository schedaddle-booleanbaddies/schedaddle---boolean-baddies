import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import ShiftSwapScreen from "@/components/swap/ShiftSwapScreen";
import { getMemberships } from "@/lib/auth/current-user";
import { loadMemberSwapWeek } from "@/lib/scheduling/swap-data";
import { answerSwap, cancelSwap, requestSwap } from "./actions";

/**
 * PB-06: a team member's swap page through their private link — how members
 * without an account reach it (migration 004, handed out by the manager).
 * Kept out of search engines and the Referer header.
 *
 * Signed-in members use /shift-swap instead, so their token stays on the
 * server. If one opens a link to their own token (an old bookmark from
 * before PB-18), they're moved there.
 */
export const metadata: Metadata = {
  title: "Shift Swap",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type ShiftSwapLinkPageProps = {
  params: Promise<{ memberToken: string }>;
  searchParams: Promise<{ week?: string | string[] }>;
};

export default async function ShiftSwapLinkPage({ params, searchParams }: ShiftSwapLinkPageProps) {
  const { memberToken } = await params;
  const { week: weekParam } = await searchParams;
  const week = typeof weekParam === "string" ? weekParam : undefined;

  const { memberships, isDemo } = await getMemberships();
  if (!isDemo && memberships.some((membership) => membership.memberToken === memberToken)) {
    redirect(week ? `/shift-swap?week=${encodeURIComponent(week)}` : "/shift-swap");
  }

  const data = await loadMemberSwapWeek(memberToken, week);
  if (!data) notFound();

  return (
    <ShiftSwapScreen
      data={data}
      basePath={`/shift-swap/${memberToken}`}
      requestAction={requestSwap.bind(null, memberToken)}
      answerAction={answerSwap.bind(null, memberToken)}
      cancelAction={cancelSwap.bind(null, memberToken)}
    />
  );
}
