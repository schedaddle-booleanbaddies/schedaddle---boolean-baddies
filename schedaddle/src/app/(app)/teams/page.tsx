import type { Metadata } from "next";
import TeamsScreen from "@/components/teams/TeamsScreen";

export const metadata: Metadata = { title: "Teams" };

/** Teams (Figma "Teams"). PB-18 AC 2 and AC 3. */
export default function TeamsPage() {
  return <TeamsScreen />;
}
