"use client";

import { startTransition, useActionState, useState } from "react";
import type { PostAnnouncementResult } from "@/app/(app)/announcements/actions";
import Dialog from "@/components/app/Dialog";

type Action = (previous: PostAnnouncementResult, formData: FormData) => Promise<PostAnnouncementResult>;

/**
 * Delete on the member's own announcement, with a confirm step.
 * delete_team_announcement (migration 028) checks it really is theirs.
 */
export default function DeleteAnnouncementButton({
  action,
  announcementId,
  label,
}: {
  /** deleteAnnouncement, bound to the team and the post. */
  action: Action;
  announcementId: string;
  /** The post's title, or the start of its message, for screen readers. */
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [result, submit, deleting] = useActionState(action, null);
  const [resultShown, setResultShown] = useState(false);
  const error = resultShown && result && !result.ok && !deleting ? result.message : null;
  const titleId = `delete-${announcementId}-title`;
  const bodyId = `delete-${announcementId}-body`;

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
        Delete<span className="sr-only"> announcement: {label}</span>
      </button>

      {open && (
        <Dialog
          labelledBy={titleId}
          describedBy={bodyId}
          onClose={() => setOpen(false)}
          closeDisabled={deleting}
          // Once deleted, this post and its button are gone.
          returnFocusTo="[data-compose-opener]"
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (deleting) return;
              const formData = new FormData(event.currentTarget);
              setResultShown(true);
              startTransition(() => submit(formData));
            }}
            className="flex flex-col gap-[16px]"
          >
            <h2 id={titleId} className="text-[22px] font-bold text-ink">
              Delete this announcement?
            </h2>
            <p id={bodyId} className="text-[14px] text-ink-muted">
              It disappears for everyone on the team. This can&apos;t be undone.
            </p>
            {error && (
              <p role="alert" className="text-[14px] text-[#8a1c1c]">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-[12px]">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={deleting}
                className="rounded-[8px] border-[1.5px] border-ink bg-white px-[20px] py-[10px] text-[14px] font-medium text-ink hover:bg-surface-subtle disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deleting}
                className="rounded-[8px] bg-[#a42a2a] px-[20px] py-[11px] text-[14px] font-medium text-white hover:bg-[#8a1c1c] disabled:opacity-70"
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
