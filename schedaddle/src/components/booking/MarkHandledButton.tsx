"use client";

import { useActionState } from "react";
import type { ResolveRequestResult } from "@/app/(app)/availability/booking-links/actions";

type Action = (previous: ResolveRequestResult, formData: FormData) => Promise<ResolveRequestResult>;

/** PB-20 AC 3: takes a time request off the host's list. */
export default function MarkHandledButton({ action, guestName }: { action: Action; guestName: string }) {
  const [result, submit, saving] = useActionState(action, null);

  return (
    <form action={submit} className="flex flex-col items-end gap-[4px]">
      <button
        type="submit"
        disabled={saving}
        className="shrink-0 rounded-[8px] border border-[#dce5df] bg-white px-[12px] py-[7px] text-[12px] font-medium text-[#1a1d29] hover:bg-[#f4f8f5] disabled:text-[#5e6471]"
      >
        {saving ? "Saving…" : "Mark handled"}
        <span className="sr-only">: {guestName}&apos;s request</span>
      </button>
      {result && !result.ok && (
        <span role="alert" className="text-[11px] text-[#9c3a37]">
          {result.message}
        </span>
      )}
    </form>
  );
}
