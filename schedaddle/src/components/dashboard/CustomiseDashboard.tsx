"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { SaveLayoutResult } from "@/app/(app)/dashboard/actions";
import {
  cardInfo,
  DEFAULT_LAYOUT,
  moveCard,
  toggleCard,
  type LayoutEntry,
} from "@/lib/dashboard/layout";

/** Six-dot drag handle from the Figma rows. */
function Grip() {
  return (
    <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true" className="shrink-0">
      {[2, 7, 12].flatMap((y) =>
        [2, 8].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" fill="#a3aab5" />),
      )}
    </svg>
  );
}

/**
 * Customise button + "Customise your dashboard" dialog (Figma "Customise
 * Dashboard"). PB-14.
 *
 * Changes are a draft until Save Layout (AC 1, AC 2); Cancel or Escape throws
 * the draft away (AC 4). Rows reorder by dragging, or from the keyboard by
 * focusing a row's handle and pressing the up and down arrows.
 */
export default function CustomiseDashboard({
  layout,
  loaded,
  save,
}: {
  /** The saved layout the Dashboard is showing now. */
  layout: LayoutEntry[];
  /** False when the saved layout couldn't be loaded (migration 013 missing?). */
  loaded: boolean;
  save: (layout: LayoutEntry[]) => Promise<SaveLayoutResult>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<LayoutEntry[]>(layout);
  const [dragging, setDragging] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [saving, startSaving] = useTransition();
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const handles = useRef<(HTMLButtonElement | null)[]>([]);

  function openDialog() {
    setDraft(layout);
    setError(null);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setDragging(null);
    opener.current?.focus();
  }

  useEffect(() => {
    if (open) dialog.current?.focus();
  }, [open]);

  function move(from: number, to: number, fromKeyboard: boolean) {
    if (to < 0 || to >= draft.length || from === to) return;
    setDraft((current) => moveCard(current, from, to));
    if (fromKeyboard) {
      setAnnouncement(`${cardInfo(draft[from]!.id).title} moved to position ${to + 1} of ${draft.length}.`);
      // Keep focus on the handle that moved.
      requestAnimationFrame(() => handles.current[to]?.focus());
    }
  }

  function submit() {
    setError(null);
    startSaving(async () => {
      const result = await save(draft);
      if (!result.ok) return setError(result.message);
      // Show the saved layout behind the dialog straight away (AC 1, AC 2).
      router.refresh();
      close();
    });
  }

  return (
    <>
      <button
        ref={opener}
        type="button"
        onClick={openDialog}
        aria-haspopup="dialog"
        className="flex shrink-0 items-center justify-center gap-[8px] rounded-[8px] border border-[#dce5df] bg-white px-[16px] py-[11px] hover:bg-[#f8faf8]"
      >
        <Image src="/figma/icon-customise.svg" alt="" width={16} height={16} className="size-[16px]" />
        <span className="text-[14px] font-medium text-[#1a1d29]">Customise</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(26,29,41,0.45)] px-[16px] py-[24px]">
          <div
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="customise-title"
            aria-describedby="customise-description"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !saving) close();
            }}
            className="flex max-h-full w-full max-w-[520px] flex-col gap-[20px] overflow-y-auto rounded-[16px] border border-[#e5e7eb] bg-white p-[24px] shadow-[0px_4px_8px_3px_rgba(20,32,26,0.06),0px_1px_3px_0px_rgba(20,32,26,0.08)] focus:outline-none sm:p-[32px]"
          >
            <div className="flex flex-col gap-[6px]">
              <h2 id="customise-title" className="text-[22px] font-bold text-[#1a1d29]">
                Customise your dashboard
              </h2>
              <p id="customise-description" className="text-[14px] text-[#676e7c]">
                Turn cards on or off, and drag to reorder. A manager and a shift worker want different things here.
              </p>
            </div>

            {!loaded && (
              <p role="status" className="rounded-[8px] bg-[#fbf0da] px-[14px] py-[10px] text-[13px] text-[#6b4b0f]">
                Your saved layout couldn&apos;t be loaded, so this is the default. Saving may not work until the
                database has migration 013.
              </p>
            )}

            <ul className="overflow-hidden rounded-[12px] border border-[#dce5df]">
              {draft.map((entry, index) => {
                const card = cardInfo(entry.id);
                const labelId = `customise-card-${entry.id}`;
                return (
                  <li
                    key={entry.id}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      // Firefox won't start a drag without data.
                      event.dataTransfer.setData("text/plain", entry.id);
                      setDragging(index);
                    }}
                    onDragEnter={() => {
                      if (dragging === null || dragging === index) return;
                      move(dragging, index, false);
                      setDragging(index);
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => event.preventDefault()}
                    onDragEnd={() => setDragging(null)}
                    className={`flex items-center gap-[14px] border-b border-[#dce5df] px-[16px] py-[11px] last:border-b-0 ${
                      dragging === index ? "bg-[#f4f8f5] opacity-70" : "bg-white"
                    }`}
                  >
                    <button
                      ref={(element) => {
                        handles.current[index] = element;
                      }}
                      type="button"
                      aria-label={`Reorder ${card.title}, position ${index + 1} of ${draft.length}. Use the up and down arrow keys.`}
                      onKeyDown={(event) => {
                        if (event.key === "ArrowUp") {
                          event.preventDefault();
                          move(index, index - 1, true);
                        } else if (event.key === "ArrowDown") {
                          event.preventDefault();
                          move(index, index + 1, true);
                        }
                      }}
                      className="flex cursor-grab items-center justify-center rounded-[4px] p-[4px] focus-visible:outline-2 focus-visible:outline-[#2f7d4f] active:cursor-grabbing"
                    >
                      <Grip />
                    </button>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        id={labelId}
                        className={`text-[14px] font-medium ${entry.visible ? "text-[#1a1d29]" : "text-[#676e7c]"}`}
                      >
                        {card.title}
                      </span>
                      <span className="text-[12px] text-[#676e7c]">{card.description}</span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={entry.visible}
                      aria-labelledby={labelId}
                      onClick={() => setDraft((current) => toggleCard(current, entry.id))}
                      className={`flex h-[22px] w-[40px] shrink-0 items-center rounded-[11px] px-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f7d4f] ${
                        entry.visible ? "justify-end bg-[#2f7d4f]" : "justify-start bg-[#dce5df]"
                      }`}
                    >
                      <span className="size-[18px] rounded-[9px] bg-white" />
                    </button>
                  </li>
                );
              })}
            </ul>

            <p aria-live="polite" className="sr-only">
              {announcement}
            </p>

            {draft.every((entry) => !entry.visible) && (
              <p className="text-[13px] text-[#676e7c]">
                Every card is off, so your Dashboard will only show the greeting.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-[12px]">
              <button
                type="button"
                onClick={() => setDraft(DEFAULT_LAYOUT.map((entry) => ({ ...entry })))}
                className="mr-auto text-[13px] font-medium text-[#676e7c] hover:text-[#1a1d29]"
              >
                Reset to default
              </button>
              <button
                type="button"
                onClick={close}
                disabled={saving}
                className="rounded-[8px] border border-[#dce5df] bg-white px-[20px] py-[11px] text-[14px] font-medium text-[#1a1d29] hover:bg-[#f8faf8]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={saving}
                className="rounded-[8px] bg-[#2f7d4f] px-[20px] py-[11px] text-[14px] font-medium text-white hover:bg-[#24603c] disabled:opacity-70"
              >
                {saving ? "Saving…" : "Save Layout"}
              </button>
            </div>

            {error && (
              <p role="alert" className="text-right text-[14px] text-[#8a1c1c]">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
