import type { Metadata } from "next";
import TeamsScreen from "@/components/teams/TeamsScreen";
import { looksLikeId } from "@/lib/scheduling/schedule-data";

export const metadata: Metadata = { title: "Teams" };

/**
 * Teams (Figma "Teams"). PB-18 AC 2 and AC 3. Join a Team comes back here
 * with ?joined=<team>, or ?already=<team> for someone already on it (PB-19).
 */
export default async function TeamsPage({ searchParams }: PageProps<"/teams">) {
  const { joined, already } = await searchParams;
  const team = (value: string | string[] | undefined) => (typeof value === "string" && looksLikeId(value) ? value : null);
  const alreadyOn = team(already);
  const joinedTeam = team(joined);
  return (
    <TeamsScreen
      joined={
        alreadyOn
          ? { kind: "already", teamId: alreadyOn }
          : joinedTeam
            ? { kind: "joined", teamId: joinedTeam }
            : undefined
      }
    />
  );
}
