import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import { getMembershipFor } from "@/lib/auth/current-user";
import { looksLikeId } from "@/lib/scheduling/schedule-data";

export const metadata: Metadata = { title: "Invite Members" };

type InvitePageProps = {
  params: Promise<{ teamId: string }>;
};

/**
 * PLACEHOLDER for Invite Members (Figma "Invite Members"), which PB-19
 * builds. PB-21's Invite Teammates button (Create Poll with no teammates)
 * already points here, at the address agreed for PB-19, so it never lands
 * on a 404. PB-19: replace this whole file.
 */
export default async function InviteMembersPage({ params }: InvitePageProps) {
  const { teamId } = await params;
  if (!looksLikeId(teamId)) notFound();
  // PB-18: the user's own teams, real or demo; anyone else's team is a 404.
  const membership = await getMembershipFor(teamId);
  if (!membership) notFound();
  const { teamName } = membership;

  return (
    <div className="flex min-h-screen flex-col gap-[24px] px-[24px] py-[32px] lg:px-[56px] lg:py-[48px]">
      <AppHeader page="Invite Members" />

      <div className="flex flex-col gap-[5px]">
        <h1 className="text-[34px] font-semibold text-[#1a1d29]">Invite Members</h1>
        <p className="text-[15px] text-[#676e7c]">Bring your team into {teamName}.</p>
      </div>

      <section className="flex flex-col items-center gap-[12px] rounded-[16px] border border-dashed border-[#c9d8ce] bg-[#f4f8f5] px-[24px] py-[56px] text-center">
        <span className="flex size-[52px] items-center justify-center rounded-full bg-white">
          <Image src="/figma/glyph-teams.svg" alt="" width={24} height={24} />
        </span>
        <h2 className="text-[20px] font-semibold text-[#1a1d29]">Invites are coming soon</h2>
        <p className="max-w-[440px] text-[14px] text-[#676e7c]">
          Soon you&apos;ll share a team code here and everyone who enters it joins {teamName}. Until then, ask a
          teammate who manages the team to add people.
        </p>
        <Link
          href="/availability/polls/new"
          className="mt-[4px] rounded-[8px] border border-[#dce5df] bg-white px-[20px] py-[11px] text-[14px] font-medium text-[#1a1d29] hover:bg-[#f8faf8]"
        >
          Back to Create Poll
        </Link>
      </section>

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
