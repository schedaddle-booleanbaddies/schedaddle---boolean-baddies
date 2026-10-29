import type { Metadata } from "next";
import TeamsScreen from "@/components/teams/TeamsScreen";

export const metadata: Metadata = { title: "Teams" };

/**
 * Teams (Figma "Teams"). PB-18 AC 2 and AC 3. Join a Team comes back here
 * with ?joined=1, or ?already=1 for someone already on the team (PB-19).
 */
export default async function TeamsPage({ searchParams }: PageProps<"/teams">) {
  const { joined, already } = await searchParams;
  return <TeamsScreen joined={already === "1" ? "already" : joined === "1" ? "joined" : undefined} />;
}
