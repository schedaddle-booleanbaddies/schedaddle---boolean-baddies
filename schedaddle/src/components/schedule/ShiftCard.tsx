"use client";

import { useActionState, useRef } from "react";
import type { ActionResult } from "@/app/(app)/teams/[teamId]/schedule/[managerToken]/actions";
import type { ShiftCheckStatus } from "@/lib/scheduling/shift-conflicts";
import StatusBadge from "./StatusBadge";

type Action = (previous: ActionResult, formData: FormData) => Promise<ActionResult>;

export type MemberOption = { id: string; name: string; status: ShiftCheckStatus };

const CARD_STYLE: Record<ShiftCheckStatus | "open", string> = {
  available: "border-[#4e9e70] bg-[#76be92]",
  conflict: "border-[#d98c8c] bg-[#fae3e3]",
  "no-availability": "border-[#e0bf7f] bg-[#fbf0da]",
  open: "border-dashed border-[#9fb8a8] bg-white",
};

const OPTION_SUFFIX: Record<ShiftCheckStatus, string> = {
  available: "available",
  conflict: "conflict",
  "no-availability": "no availability",
};

/**
 * One shift in the week grid (PB-05). Picking someone in the list saves
 * straight away; the option text says whether they're free, so the manager
 * sees a conflict before choosing (AC 3), not only after.
 */
export default function ShiftCard({
  shiftId,
  time,
  position,
  memberId,
  status,
  detail,
  published,
  swapPending = false,
  options,
  assignAction,
  deleteAction,
}: {
  shiftId: string;
  time: { short: string; full: string };
  position: string;
  memberId: string | null;
  status: ShiftCheckStatus | "open";
  /** Why it conflicts, in words, e.g. "Not available 1:00 PM–5:00 PM". */
  detail: string | null;
  published: boolean;
  /** In an open swap request, so the assignment may change once approved. */
  swapPending?: boolean;
  options: MemberOption[];
  assignAction: Action;
  deleteAction: Action;
}) {
  const [assignResult, assign, assigning] = useActionState(assignAction, null);
  const [deleteResult, remove, removing] = useActionState(deleteAction, null);
  const assignForm = useRef<HTMLFormElement>(null);
  const error = [assignResult, deleteResult].find((result) => result && !result.ok);
  const selectId = `assign-${shiftId}`;

  return (
    <article
      aria-label={`${position}, ${time.full}`}
      className={`flex flex-col gap-[6px] rounded-[8px] border p-[8px] ${CARD_STYLE[status]} ${assigning || removing ? "opacity-60" : ""}`}
    >
      <div className="flex items-start justify-between gap-[4px]">
        <span className="text-[13px] leading-[18px] font-semibold text-[#1a1d29]" title={time.full}>
          {time.short}
        </span>
        <span
          className={`rounded-[4px] px-[5px] py-px text-[10px] font-medium ${
            published ? "bg-white/70 text-[#24603c]" : "border border-[#1a1d29]/20 text-[#1a1d29]"
          }`}
        >
          {published ? "Published" : "Draft"}
        </span>
      </div>

      <span className="text-[11px] leading-[14px] text-[#1a1d29]">{position}</span>
      {swapPending && (
        // PB-06 AC 4: the assignment below stays until the swap is approved.
        <span className="w-fit rounded-[4px] bg-white/80 px-[5px] py-px text-[10px] font-medium text-[#1a1d29]">
          ⇄ Swap pending
        </span>
      )}

      <div>
        <StatusBadge status={status} />
      </div>
      {detail && (
        <p className={`text-[11px] leading-[14px] ${status === "conflict" ? "text-[#8a1c1c]" : "text-[#6b4500]"}`}>
          {detail}
        </p>
      )}

      <form ref={assignForm} action={assign}>
        <input type="hidden" name="shiftId" value={shiftId} />
        <label htmlFor={selectId} className="sr-only">
          Assigned to
        </label>
        <select
          // Remount when the saved assignment changes, so the list shows what's stored.
          key={memberId ?? ""}
          id={selectId}
          name="memberId"
          defaultValue={memberId ?? ""}
          disabled={assigning}
          onChange={() => assignForm.current?.requestSubmit()}
          className="w-full rounded-[6px] border border-[#dce5df] bg-white px-[4px] py-[3px] text-[12px] text-[#1a1d29]"
        >
          <option value="">Open shift</option>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name} · {OPTION_SUFFIX[option.status]}
            </option>
          ))}
        </select>
      </form>

      <form action={remove}>
        <input type="hidden" name="shiftId" value={shiftId} />
        <button
          type="submit"
          disabled={removing}
          className="text-[11px] text-[#1a1d29] underline underline-offset-2"
          aria-label={`Remove ${position} shift, ${time.full}`}
        >
          Remove
        </button>
      </form>

      {error && (
        <p role="alert" className="text-[11px] leading-[14px] text-[#8a1c1c]">
          {error.message}
        </p>
      )}
    </article>
  );
}
