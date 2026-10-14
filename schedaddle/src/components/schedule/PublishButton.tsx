"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/app/(app)/teams/[teamId]/schedule/[managerToken]/actions";

/**
 * Publishes the week. Disabled while anything conflicts (PB-05 AC 3); the
 * server action checks again, so this is a convenience, not the guard.
 */
export default function PublishButton({
  conflicts,
  drafts,
  action,
}: {
  conflicts: number;
  drafts: number;
  action: (previous: ActionResult) => Promise<ActionResult>;
}) {
  const [result, publish, publishing] = useActionState(action, null);
  const blocked = conflicts > 0;

  let note = "";
  if (blocked) note = `Fix ${conflicts} ${conflicts === 1 ? "conflict" : "conflicts"} to publish.`;
  else if (drafts === 0) note = "Nothing new to publish.";
  else note = `${drafts} ${drafts === 1 ? "draft" : "drafts"} ready.`;

  // An error stays until the next try. A success only stays while it's still
  // true: once a shift is edited back into draft, the live count is what matters.
  const shown = result && (!result.ok || (drafts === 0 && !blocked)) ? result : null;

  return (
    <form action={publish} className="flex flex-col items-start gap-[6px] sm:items-end">
      <button
        type="submit"
        disabled={blocked || drafts === 0 || publishing}
        aria-describedby="publish-note"
        className="rounded-[8px] bg-[#2f7d4f] px-[18px] py-[11px] text-[14px] font-semibold text-white disabled:cursor-not-allowed disabled:bg-[#9fb8a8]"
      >
        {publishing ? "Publishing…" : "Publish week"}
      </button>
      <p
        id="publish-note"
        role={shown ? (shown.ok ? "status" : "alert") : undefined}
        className={`text-[12px] ${blocked || (shown && !shown.ok) ? "text-[#8a1c1c]" : "text-[#676e7c]"}`}
      >
        {shown?.message ?? note}
      </p>
    </form>
  );
}
