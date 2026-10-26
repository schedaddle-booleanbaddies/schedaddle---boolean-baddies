"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import type { SaveLayoutResult } from "@/app/(app)/dashboard/actions";
import Dialog from "@/components/app/Dialog";
import Switch from "@/components/app/Switch";
import {
  cardInfo,
  DEFAULT_LAYOUT,
  dropIndex,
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
 * the draft away (AC 4). Rows reorder by dragging their handle — with a mouse
 * or a finger — or from the keyboard: focus a handle and press the up and
 * down arrows.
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
  // Read out by screen readers after a keyboard move.
  const [liveMessage, setLiveMessage] = useState("");
  const [saving, startSaving] = useTransition();
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const handles = useRef<(HTMLButtonElement | null)[]>([]);

  function openDialog() {
    setDraft(layout);
    setError(null);
    setLiveMessage("");
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setDragging(null);
  }

  function moveByKeyboard(from: number, to: number) {
    if (to < 0 || to >= draft.length) return;
    setDraft((current) => moveCard(current, from, to));
    setLiveMessage(`${cardInfo(draft[from]!.id).title} moved to position ${to + 1} of ${draft.length}.`);
    // Keep focus on the handle that moved.
    requestAnimationFrame(() => handles.current[to]?.focus());
  }

  function dragTo(pointerY: number) {
    if (dragging === null) return;
    const middles = rows.current.map((row) => {
      const box = row?.getBoundingClientRect();
      return box ? box.top + box.height / 2 : 0;
    });
    const to = dropIndex(pointerY, middles, dragging);
    if (to === dragging) return;
    setDraft((current) => moveCard(current, dragging, to));
    setDragging(to);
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
        type="button"
        onClick={openDialog}
        aria-haspopup="dialog"
        className="flex shrink-0 items-center justify-center gap-[8px] rounded-[8px] border border-line bg-white px-[16px] py-[11px] hover:bg-surface-subtle"
      >
        <Image src="/figma/icon-customise.svg" alt="" width={16} height={16} className="size-[16px]" />
        <span className="text-[14px] font-medium text-ink">Customise</span>
      </button>

      {open && (
        <Dialog
          labelledBy="customise-title"
          describedBy="customise-description"
          onClose={close}
          closeDisabled={saving}
          className="gap-[20px] shadow-[0px_4px_8px_3px_rgba(20,32,26,0.06),0px_1px_3px_0px_rgba(20,32,26,0.08)]"
        >
          <div className="flex flex-col gap-[6px]">
            <h2 id="customise-title" className="text-[22px] font-bold text-ink">
              Customise your dashboard
            </h2>
            <p id="customise-description" className="text-[14px] text-ink-muted">
              Turn cards on or off, and drag to reorder. A manager and a shift worker want different things here.
            </p>
          </div>

          {!loaded && (
            <p role="status" className="rounded-[8px] bg-[#fbf0da] px-[14px] py-[10px] text-[13px] text-[#6b4b0f]">
              Your saved layout couldn&apos;t be loaded, so this is the default. Saving may not work until the
              database has migration 013.
            </p>
          )}

          <ul className="overflow-hidden rounded-[12px] border border-line">
            {draft.map((entry, index) => {
              const card = cardInfo(entry.id);
              const labelId = `customise-card-${entry.id}`;
              return (
                <li
                  key={entry.id}
                  ref={(element) => {
                    rows.current[index] = element;
                  }}
                  className={`flex items-center gap-[14px] border-b border-line px-[16px] py-[11px] last:border-b-0 ${
                    dragging === index ? "bg-surface-card shadow-[inset_0_0_0_1.5px_var(--brand)]" : "bg-white"
                  }`}
                >
                  <button
                    ref={(element) => {
                      handles.current[index] = element;
                    }}
                    type="button"
                    aria-label={`Reorder ${card.title}, position ${index + 1} of ${draft.length}. Use the up and down arrow keys.`}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                        event.preventDefault();
                        moveByKeyboard(index, index + (event.key === "ArrowUp" ? -1 : 1));
                      }
                    }}
                    // Pointer events cover mouse, touch and pen alike.
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId);
                      setDragging(index);
                    }}
                    onPointerMove={(event) => dragTo(event.clientY)}
                    onPointerUp={() => setDragging(null)}
                    onPointerCancel={() => setDragging(null)}
                    // touch-none: a finger on the handle drags the row instead of scrolling.
                    className="flex cursor-grab touch-none items-center justify-center rounded-[4px] p-[6px] focus-visible:outline-2 focus-visible:outline-brand active:cursor-grabbing"
                  >
                    <Grip />
                  </button>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span id={labelId} className={`text-[14px] font-medium ${entry.visible ? "text-ink" : "text-ink-muted"}`}>
                      {card.title}
                    </span>
                    <span className="text-[12px] text-ink-muted">{card.description}</span>
                  </span>
                  <Switch
                    checked={entry.visible}
                    labelledBy={labelId}
                    onChange={() => setDraft((current) => toggleCard(current, entry.id))}
                  />
                </li>
              );
            })}
          </ul>

          <p aria-live="polite" className="sr-only">
            {liveMessage}
          </p>

          {draft.every((entry) => !entry.visible) && (
            <p className="text-[13px] text-ink-muted">Every card is off, so your Dashboard will only show the greeting.</p>
          )}

          <div className="flex flex-wrap items-center gap-[12px]">
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_LAYOUT.map((entry) => ({ ...entry })))}
              className="mr-auto text-[13px] font-medium text-ink-muted hover:text-ink"
            >
              Reset to default
            </button>
            <button
              type="button"
              onClick={close}
              disabled={saving}
              className="rounded-[8px] border border-line bg-white px-[20px] py-[11px] text-[14px] font-medium text-ink hover:bg-surface-subtle disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={saving}
              className="rounded-[8px] bg-brand px-[20px] py-[11px] text-[14px] font-medium text-white hover:bg-brand-strong disabled:opacity-70"
            >
              {saving ? "Saving…" : "Save Layout"}
            </button>
          </div>

          {error && (
            <p role="alert" className="text-right text-[14px] text-[#8a1c1c]">
              {error}
            </p>
          )}
        </Dialog>
      )}
    </>
  );
}
