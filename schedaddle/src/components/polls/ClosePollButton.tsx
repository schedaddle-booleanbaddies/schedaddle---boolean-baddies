"use client";

import { startTransition, useActionState, useState } from "react";
import type { ClosePollResult } from "@/app/(app)/availability/polls/[eventId]/[organizerToken]/actions";

/** PB-04 AC 3. Asks once more before closing, since it can't be undone. */
export default function ClosePollButton({ action }: { action: () => Promise<ClosePollResult> }) {
  const [confirming, setConfirming] = useState(false);
  const [result, close, closing] = useActionState(action, null);

  return (
    <div className="flex flex-col items-end gap-[6px]">
      {confirming ? (
        <div className="flex flex-wrap items-center justify-end gap-[8px]">
          <span className="text-[13px] text-ink-muted">Stop taking answers?</span>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="rounded-[10px] border border-line bg-white px-[14px] py-[9px] text-[14px] font-medium text-ink"
          >
            Keep Open
          </button>
          <button
            type="button"
            disabled={closing}
            onClick={() => startTransition(() => close())}
            className="rounded-[10px] bg-[#8a1c1c] px-[14px] py-[9px] text-[14px] font-semibold text-white disabled:opacity-50"
          >
            {closing ? "Closing…" : "Close Poll"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="rounded-[10px] border border-line bg-white px-[18px] py-[10px] text-[14px] font-medium text-ink"
        >
          Close Poll
        </button>
      )}
      {result && !result.ok && (
        <p role="alert" className="text-[13px] text-[#8a1c1c]">
          {result.message}
        </p>
      )}
    </div>
  );
}
