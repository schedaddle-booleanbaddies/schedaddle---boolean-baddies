import type { Metadata } from "next";
import TeamsScreen from "@/components/teams/TeamsScreen";
import { prefillCode } from "@/lib/teams/invites";

/**
 * Teams with Join a Team open over it (Figma "Join a Team"). PB-19 AC 2 and
 * AC 3. An invite link, /teams/join?code=SCRUM1-A4F2-K9QM, fills the code
 * in.
 *
 * The address can carry an invite code, so keep it out of search engines
 * and out of the Referer header.
 */
export const metadata: Metadata = {
  title: "Join a Team",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function JoinTeamPage({ searchParams }: PageProps<"/teams/join">) {
  const { code } = await searchParams;
  return <TeamsScreen join={{ code: prefillCode(code) }} />;
}
