import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ShiftSwapScreen from "@/components/swap/ShiftSwapScreen";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadMemberSwapWeek } from "@/lib/scheduling/swap-data";
import { answerSwapForTeam, cancelSwapForTeam, requestSwapForTeam } from "./[memberToken]/actions";

export const metadata: Metadata = { title: "Shift Swap" };

/**
 * The sidebar's Shift Swap: the current member's swap page (PB-06) for the
 * team they have selected.
 *
 * Shown right here rather than redirecting to /shift-swap/<member token>:
 * since PB-18 a signed-in member's token also carries their team role
 * (an admin's token can change roles), so it must stay on the server and
 * out of the address bar, browser history and server logs. The actions get
 * only the team and look the token up themselves.
 */
export default async function ShiftSwapPage({ searchParams }: PageProps<"/shift-swap">) {
  const { week } = await searchParams;
  const user = await getCurrentUser();

  const data = await loadMemberSwapWeek(user.memberToken, typeof week === "string" ? week : undefined);
  if (!data) notFound();

  return (
    <ShiftSwapScreen
      data={data}
      basePath="/shift-swap"
      requestAction={requestSwapForTeam.bind(null, user.teamId)}
      answerAction={answerSwapForTeam.bind(null, user.teamId)}
      cancelAction={cancelSwapForTeam.bind(null, user.teamId)}
    />
  );
}
