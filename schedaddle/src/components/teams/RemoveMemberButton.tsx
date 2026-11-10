"use client";

import { startTransition, useActionState, useState } from "react";
import type { RemoveMemberResult } from "@/app/(app)/teams/actions";
import Dialog from "@/components/app/Dialog";

type Action = (previous: RemoveMemberResult, formData: FormData) => Promise<RemoveMemberResult>;

/**
 * An admin's Remove for one member on the Teams screen, with a confirm step
 * that says what goes with them. remove_team_member (migration 027) has the
 * final say, and its reason shows in the dialog.
 */
export default function RemoveMemberButton({
  action,
  memberId,
  name,
  teamName,
}: {
  /** removeMember, bound to the team on screen. */
  action: Action;
  memberId: string;
  name: string;
  teamName: string;
}) {
  const [open, setOpen] = useState(false);
  const [result, submit, removing] = useActionState(action, null);
  const [resultShown, setResultShown] = useState(false);
  const error = resultShown && result && !result.ok && !removing ? result.message : null;
  const titleId = `remove-${memberId}-title`;
  const bodyId = `remove-${memberId}-body`;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setResultShown(false);
          setOpen(true);
        }}
        aria-haspopup="dialog"
        className="rounded-[6px] px-[8px] py-[4px] text-[12px] font-medium text-[#8a1c1c] hover:bg-[#fdf3f3]"
      >
        Remove<span className="sr-only"> {name}</span>
      </button>

      {open && (
        <Dialog labelledBy={titleId} describedBy={bodyId} onClose={() => setOpen(false)} closeDisabled={removing}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (removing) return;
              const formData = new FormData(event.currentTarget);
              setResultShown(true);
              startTransition(() => submit(formData));
            }}
            className="flex flex-col gap-[16px]"
          >
            <input type="hidden" name="memberId" value={memberId} />
            <h2 id={titleId} className="text-[22px] font-bold text-ink">
              Remove {name} from {teamName}?
            </h2>
            <div id={bodyId} className="flex flex-col gap-[8px] text-[14px] text-ink-muted">
              <p>
                They lose access to the team&apos;s schedule, announcements and polls. Their shifts stay on the
                schedule as open shifts, and their announcements stay.
              </p>
              <p>
                Their saved availability, swap requests, and booking links (with the bookings made on them) are
                deleted. This can&apos;t be undone; to come back they&apos;ll need a new invite code.
              </p>
            </div>
            {error && (
              <p role="alert" className="text-[14px] text-[#8a1c1c]">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-[12px]">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={removing}
                className="rounded-[8px] border-[1.5px] border-ink bg-white px-[20px] py-[10px] text-[14px] font-medium text-ink hover:bg-surface-subtle disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={removing}
                className="rounded-[8px] bg-[#a42a2a] px-[20px] py-[11px] text-[14px] font-medium text-white hover:bg-[#8a1c1c] disabled:opacity-70"
              >
                {removing ? "Removing…" : `Remove ${name}`}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
