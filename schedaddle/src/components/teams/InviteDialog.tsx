"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { startTransition, useActionState } from "react";
import type { RegenerateInviteResult } from "@/app/(app)/teams/actions";
import CopyTextButton from "@/components/app/CopyTextButton";
import Dialog from "@/components/app/Dialog";
import { joinPath, spokenCode } from "@/lib/teams/invites";

type Action = (previous: RegenerateInviteResult, formData: FormData) => Promise<RegenerateInviteResult>;

/** The team's code and when it expires, or why it isn't shown. */
export type InviteShown =
  | { ok: true; code: string; /** e.g. "Expires April 20 · 7 days from now" */ expiry: string }
  | { ok: false; reason: "not-allowed" | "demo" | "error" };

const SECONDARY =
  "rounded-[8px] border-[1.5px] border-ink bg-white px-[20px] py-[11px] text-[14px] font-medium text-ink hover:bg-surface-subtle";
const PRIMARY = "rounded-[8px] bg-brand px-[24px] py-[12px] text-[14px] font-medium text-white hover:bg-brand-strong";

/**
 * Invite Members (Figma "Invite Members"). PB-19 AC 1.
 *
 * Shows the team's invite code to its admins and managers: anyone who
 * enters it on Join a Team joins as a member. Copy Join Link copies a link
 * to Join a Team with the code filled in. Regenerate Code replaces the code,
 * so the old one stops working at once. Everyone else is told why there's
 * no code. The Figma's email invites aren't built: there's no email service
 * yet.
 */
export default function InviteDialog({
  teamName,
  invite,
  created,
  regenerate,
}: {
  teamName: string;
  invite: InviteShown;
  /** Straight after Create Team. */
  created: boolean;
  /** regenerateInvite, bound to the team on screen. */
  regenerate: Action;
}) {
  const router = useRouter();
  const [result, submit, regenerating] = useActionState(regenerate, null);
  // Emptied while regenerating, so the same message is announced again if it comes back.
  const message = regenerating ? null : result;

  function close() {
    router.push("/teams");
  }

  let subtitle = `Share this code. Anyone who enters it joins ${teamName} as a Member. Codes are case-insensitive.`;
  if (!invite.ok && invite.reason === "not-allowed") {
    subtitle = `Only team admins and managers can invite people. Ask an admin of ${teamName} for the code.`;
  } else if (!invite.ok && invite.reason === "demo") {
    subtitle = "You're viewing a demo team, so nobody can join it. Create your own team to invite people.";
  } else if (!invite.ok) {
    subtitle =
      "We couldn't load the invite code. Refresh the page to try again. If it keeps happening, the database may be missing migration 019.";
  }

  return (
    <Dialog
      labelledBy="invite-title"
      describedBy={created ? "invite-created invite-subtitle" : "invite-subtitle"}
      onClose={close}
      // The page changes on close, so the link that opened this is replaced. Without an Invite
      // Members link (a demo team, or opened from Create Poll) focus goes to the next action there.
      returnFocusTo="[data-invite-opener], [data-create-team-opener], [data-team-sign-in] button"
      className="shadow-[0px_8px_24px_0px_rgba(20,32,26,0.16)]"
    >
      <div className="flex flex-col gap-[8px]">
        <h2 id="invite-title" className="text-[24px] leading-[32px] font-semibold break-words text-ink">
          Invite to {teamName}
        </h2>
        <p id="invite-subtitle" className="text-[14px] break-words text-ink-muted">
          {subtitle}
        </p>
      </div>

      {created && (
        <p
          id="invite-created"
          role="status"
          className="mt-[16px] rounded-[8px] bg-brand-subtle px-[14px] py-[10px] text-[13px] text-brand-strong"
        >
          Team created. Share the code so people can join.
        </p>
      )}

      {invite.ok ? (
        <>
          <div className="mt-[20px] flex flex-wrap items-center justify-between gap-[12px] rounded-[10px] border-[1.5px] border-dashed border-brand bg-[#e9f3ec] py-[13px] pr-[13px] pl-[18px]">
            {/* Shown as is, and read out a character at a time. */}
            <span id="invite-code" className="sr-only">
              Invite code: {spokenCode(invite.code)}
            </span>
            <span
              aria-hidden="true"
              className="font-mono text-[20px] font-semibold tracking-[1px] text-brand-strong sm:text-[22px]"
            >
              {invite.code}
            </span>
            <CopyTextButton
              text={invite.code}
              describedBy="invite-code"
              icon={<Image src="/figma/invite-copy.svg" alt="" width={15} height={15} className="size-[15px]" />}
              className="flex items-center gap-[7px] rounded-[8px] border border-line bg-white px-[16px] py-[9px] text-[14px] font-medium text-ink hover:bg-surface-subtle"
            />
          </div>

          <div className="mt-[12px] flex flex-wrap items-center justify-between gap-x-[12px] gap-y-[6px]">
            <p className="text-[13px] text-ink-muted">{invite.expiry}</p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (regenerating) return;
                const formData = new FormData(event.currentTarget);
                startTransition(() => submit(formData));
              }}
            >
              {/* Not disabled while working, so keyboard focus stays on it. */}
              <button
                type="submit"
                aria-disabled={regenerating}
                className="text-[13px] font-medium text-brand-text hover:underline aria-disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:hover:no-underline"
              >
                {regenerating ? "Regenerating…" : "Regenerate Code"}
              </button>
            </form>
          </div>
          {/* Always there, so screen readers announce each result as it appears. */}
          <p
            role="status"
            className={`text-[12px] ${message ? "mt-[6px]" : ""} ${
              message?.ok ? "text-brand-strong" : "text-[#8a1c1c]"
            }`}
          >
            {message?.message}
          </p>

          <div className="mt-[24px] flex flex-wrap justify-end gap-[12px]">
            <CopyTextButton
              text={() => `${window.location.origin}${joinPath(invite.code)}`}
              label="Copy Join Link"
              className={SECONDARY}
            />
            <button type="button" onClick={close} className={PRIMARY}>
              Done
            </button>
          </div>
        </>
      ) : (
        <div className="mt-[24px] flex justify-end">
          <button type="button" onClick={close} className={PRIMARY}>
            Close
          </button>
        </div>
      )}
    </Dialog>
  );
}
