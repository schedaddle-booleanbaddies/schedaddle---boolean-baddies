"use client";

import { useActionState, useState } from "react";
import type { DeleteResult } from "@/app/(app)/availability/booking-links/actions";

type Action = (previous: DeleteResult, formData: FormData) => Promise<DeleteResult>;

const QUIET =
  "shrink-0 rounded-[8px] border border-[#dce5df] bg-white px-[12px] py-[7px] text-[12px] font-medium hover:bg-[#f4f8f5]";

/**
 * Delete for a poll or booking link on Availability. Asks once, inline, so a
 * stray click doesn't delete anything; no browser pop-up.
 */
export default function DeleteButton({
  action,
  itemName,
  warning,
}: {
  action: Action;
  /** What's being deleted, for screen readers: "Team lunch". */
  itemName: string;
  /** What else goes with it: "Its bookings go too." */
  warning: string;
}) {
  const [result, submit, deleting] = useActionState(action, null);
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={`${QUIET} text-[#9c3a37]`}>
        Delete
        <span className="sr-only">: {itemName}</span>
      </button>
    );
  }

  return (
    <form action={submit} className="flex w-full flex-wrap items-center justify-end gap-[8px] rounded-[8px] bg-[#fbeeed] px-[10px] py-[8px]">
      <span role="alert" className="min-w-0 flex-1 text-[12px] text-[#1a1d29]">
        {result && !result.ok ? (
          <span className="text-[#9c3a37]">{result.message}</span>
        ) : (
          <>
            Delete <span className="font-medium">{itemName}</span>? {warning} This can&apos;t be undone.
          </>
        )}
      </span>
      <button type="button" onClick={() => setAsking(false)} disabled={deleting} className={`${QUIET} text-[#1a1d29]`}>
        Cancel
      </button>
      <button
        type="submit"
        disabled={deleting}
        className="shrink-0 rounded-[8px] bg-[#9c3a37] px-[12px] py-[7px] text-[12px] font-medium text-white hover:bg-[#7f2e2c] disabled:opacity-60"
      >
        {deleting ? "Deleting…" : "Delete"}
      </button>
    </form>
  );
}
