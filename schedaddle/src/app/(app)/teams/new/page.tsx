import type { Metadata } from "next";
import TeamsScreen from "@/components/teams/TeamsScreen";

export const metadata: Metadata = { title: "Create Team" };

/** Teams with Create a Team open over it (Figma "Create Team"). PB-18 AC 1. */
export default function CreateTeamPage() {
  return <TeamsScreen creating />;
}
