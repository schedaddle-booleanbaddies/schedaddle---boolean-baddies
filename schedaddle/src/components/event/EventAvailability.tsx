"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  buildGrid,
  cellsFromRanges,
  countAvailability,
  eventSummary,
  findBestTime,
  hoursLabel,
  rangesFromCells,
  type GridEvent,
} from "@/lib/scheduling/event-grid";
import type { TimeRange } from "@/lib/scheduling/shift-conflicts";
import { getSupabase } from "@/lib/supabase/client";
import ManualEntry from "@/components/availability/ManualEntry";
import EventRail from "./EventRail";
import HeatMap from "./HeatMap";
import PaintGrid from "./PaintGrid";
import { eventEmailHref } from "@/lib/scheduling/event-email";
import { useGuestIdentity, useOrganizerToken } from "./useGuestIdentity";

/** One row of get_public_event_availability (006). */
export type AvailabilityRow = {
  response_id: string;
  guest_name: string;
  start_time: string | null;
  end_time: string | null;
};

type Person = { responseId: string; name: string; ranges: TimeRange[] };

type EventAvailabilityProps = {
  eventId: string;
  title: string;
  event: GridEvent;
  initialRows: AvailabilityRow[];
};

type SaveState = "saved" | "saving" | "error";

/** Wait this long after the last change before saving, so a burst of edits is one save. */
const SAVE_DELAY_MS = 400;

const PANEL =
  "flex min-w-0 flex-1 flex-col gap-[14px] rounded-[12px] border border-[#dce5df] bg-white p-[20px] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]";

function groupRows(rows: AvailabilityRow[]): Person[] {
  const people = new Map<string, Person>();
  for (const row of rows) {
    let person = people.get(row.response_id);
    if (!person) {
      person = { responseId: row.response_id, name: row.guest_name, ranges: [] };
      people.set(row.response_id, person);
    }
    if (row.start_time && row.end_time) {
      person.ranges.push({ start: new Date(row.start_time), end: new Date(row.end_time) });
    }
  }
  return [...people.values()];
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

/** Copies `text`, or says what to copy by hand if the clipboard is blocked. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied");
      setTimeout(() => setStatus(""), 2000);
    } catch {
      setStatus("Select the link and copy it");
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="rounded-[6px] border border-[#c9a867] bg-white px-[10px] py-[4px] text-[12px] font-medium whitespace-nowrap text-[#6b4e0f] hover:bg-[#fffaf0]"
    >
      {status || label}
    </button>
  );
}

/** Create a Free Account: sign up, then land back on this event. */
function signUpHref(eventId: string): string {
  return `/signup?next=${encodeURIComponent(`/event/${eventId}`)}`;
}

/**
 * Figma Event Page - Creator (505:2): the share link to send, and, since this
 * browser created the event, the private results link only the organizer has.
 */
function CreatorBanner({ eventId, organizerToken, title }: { eventId: string; organizerToken: string; title: string }) {
  const shareLink = `${window.location.origin}/event/${eventId}`;
  const resultsPath = `/event/${eventId}/results/${organizerToken}`;
  const resultsLink = `${window.location.origin}${resultsPath}`;
  const justCreated = new URLSearchParams(window.location.search).has("created");

  return (
    <section className="flex w-full flex-col gap-[14px] rounded-[12px] border-[1.5px] border-[#e8d3b6] bg-[#fbf0da] py-[16px] pr-[18px] pl-[20px]">
      <div className="flex flex-col gap-[18px] md:flex-row md:items-center">
        <Image src="/figma/icon-warning.svg" alt="" width={20} height={20} className="shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
          <h2 className="text-[15px] font-semibold text-[#6b4e0f]">
            {justCreated ? "Link copied - save it somewhere" : "Your event links - save them somewhere"}
          </h2>
          <div className="flex flex-wrap items-center gap-x-[12px] gap-y-[4px]">
            {/* Shown without "https://", like the Figma; the copied link has it. */}
            <p className="font-mono text-[14px] font-medium break-all text-[#6b4e0f]">
              {shareLink.replace(/^https?:\/\//, "")}
            </p>
            <p className="text-[12px] text-[#876729]">Without an account this link is the only way back to your event.</p>
            <CopyButton text={shareLink} label="Copy link" />
          </div>
        </div>
        {/* Email: opens their own email app with both links. Account: sign up, then come back here. */}
        <div className="flex shrink-0 items-center gap-[10px]">
          <a href={eventEmailHref({ title, shareLink, resultsLink })} className="rounded-[8px] border border-[#c9a867] bg-white px-[18px] py-[11px] text-[13px] font-medium whitespace-nowrap text-[#6b4e0f] hover:bg-[#fdf8ee]">
            Email It to Me
          </a>
          <Link href={signUpHref(eventId)} className="rounded-[8px] bg-[#6b4e0f] px-[18px] py-[11px] text-[13px] font-medium whitespace-nowrap text-white hover:bg-[#563e0b]">
            Create a Free Account
          </Link>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-[10px] border-t border-[#e8d3b6] pt-[12px] md:pl-[38px]">
        <p className="text-[13px] text-[#6b4e0f]">
          <span className="font-semibold">Your private results link.</span> Only you have it, so don&apos;t share it.
        </p>
        <CopyButton text={resultsLink} label="Copy results link" />
        <Link
          href={resultsPath}
          className="rounded-[6px] bg-[#6b4e0f] px-[10px] py-[5px] text-[12px] font-medium whitespace-nowrap text-white hover:bg-[#5a410c]"
        >
          View Results
        </Link>
      </div>
    </section>
  );
}

function peopleSoFar(count: number): string {
  if (count === 0) return "No one yet";
  return count === 1 ? "1 person so far" : `${count} people so far`;
}

/**
 * PB-01 / PB-03 / PB-10: the guest event page (Figma 505:2 First Visit and
 * 581:2 Invitee). A guest adds a name, paints their times, and sees everyone's
 * availability and the best time update as they go. No account: the guest's
 * edit token lives in this browser (useGuestIdentity).
 */
export default function EventAvailability({
  eventId,
  title,
  event,
  initialRows,
}: EventAvailabilityProps) {
  const grid = useMemo(() => buildGrid(event), [event]);
  const [identity, setIdentity] = useGuestIdentity(eventId);
  const organizerToken = useOrganizerToken(eventId);
  const [rows, setRows] = useState(initialRows);

  // Cells painted since the last load. Null means "whatever is saved".
  const [draft, setDraft] = useState<Set<string> | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [nameInput, setNameInput] = useState("");
  const [nameError, setNameError] = useState("");
  const [isStarting, setIsStarting] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  // PB-11: typed entry for guests who can't drag, opened from under the grid.
  const [showManual, setShowManual] = useState(false);

  const people = useMemo(() => groupRows(rows), [rows]);
  const me = identity ? people.find((p) => p.responseId === identity.responseId) : undefined;
  const savedCells = useMemo(
    () => (me ? cellsFromRanges(grid, me.ranges) : new Set<string>()),
    [grid, me]
  );
  const myCells = draft ?? savedCells;

  // Everyone's availability, with the viewer's unsaved painting swapped in so
  // the heat map and best time follow along while they drag.
  const marked = useMemo(() => {
    const everyone = people.map((person) =>
      identity && person.responseId === identity.responseId
        ? { ...person, ranges: rangesFromCells(grid, myCells) }
        : person
    );
    return everyone.filter((person) => person.ranges.length > 0);
  }, [people, identity, grid, myCells]);

  const counts = useMemo(
    () => countAvailability(grid, marked.map((person) => person.ranges)),
    [grid, marked]
  );
  const best = useMemo(() => findBestTime(counts), [counts]);

  const refresh = useCallback(async () => {
    const { data, error } = await getSupabase().rpc("get_public_event_availability", {
      p_event_id: eventId,
    });
    if (error) {
      console.error("Failed to load event availability:", error);
      return;
    }
    setRows((data ?? []) as AvailabilityRow[]);
  }, [eventId]);

  // Pick up other people's times when the guest comes back to the tab.
  useEffect(() => {
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
  }, []);

  const save = useCallback(
    async (cells: Set<string>) => {
      if (!identity) return;
      setSaveState("saving");

      const { error } = await getSupabase().rpc("save_guest_availability", {
        p_response_id: identity.responseId,
        p_guest_submission_token: identity.token,
        p_ranges: rangesFromCells(grid, cells).map((range) => ({
          start_time: range.start.toISOString(),
          end_time: range.end.toISOString(),
        })),
      });

      if (error) {
        console.error("Failed to save availability:", error);
        if (error.message.includes("Invalid guest submission credentials")) {
          // This browser's answers are gone (or belong to another database).
          setIdentity(null);
          setDraft(null);
          setNameError("We couldn't find your earlier answers. Add your name to start again.");
          setSaveState("saved");
          return;
        }
        setSaveState("error");
        return;
      }

      setSaveState("saved");
      void refresh();
    },
    [identity, grid, refresh, setIdentity]
  );

  function commit(cells: Set<string>) {
    setDraft(cells);
    // Say it's saving straight away, not only once the wait below is over,
    // so nobody leaves thinking an unsaved change is in.
    setSaveState("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void save(cells), SAVE_DELAY_MS);
  }

  async function handleStart(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    const name = nameInput.trim();
    if (!name) {
      setNameError("Please enter your name.");
      return;
    }

    setIsStarting(true);
    setNameError("");

    const { data, error } = await getSupabase().rpc("submit_guest_response_secure", {
      p_event_id: eventId,
      p_guest_name: name,
    });
    const credentials = data as { response_id?: string; guest_submission_token?: string } | null;

    if (error || !credentials?.response_id || !credentials.guest_submission_token) {
      console.error("Failed to start guest response:", error ?? data);
      setNameError("We couldn't save your name. Please try again.");
      setIsStarting(false);
      return;
    }

    setIdentity({
      responseId: credentials.response_id,
      token: credentials.guest_submission_token,
      name,
    });
    setDraft(null);
    await refresh();
    setIsStarting(false);
  }

  async function handleRename(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!identity) return;
    const name = nameInput.trim();
    if (!name) {
      setNameError("Please enter your name.");
      return;
    }

    setIsRenaming(true);
    setNameError("");

    const { error } = await getSupabase().rpc("rename_guest_response", {
      p_response_id: identity.responseId,
      p_guest_submission_token: identity.token,
      p_guest_name: name,
    });

    setIsRenaming(false);
    if (error) {
      console.error("Failed to change guest name:", error);
      setNameError("We couldn't change your name. Please try again.");
      return;
    }

    setIdentity({ ...identity, name });
    setIsEditingName(false);
    void refresh();
  }

  const hoursMarked = `${hoursLabel(myCells.size, grid.slotMinutes)} marked`;

  return (
    <div className="flex w-full flex-col gap-[20px]">
      {organizerToken ? (
        <CreatorBanner eventId={eventId} organizerToken={organizerToken} title={title} />
      ) : identity && (
        <section className="flex w-full flex-col gap-[18px] rounded-[12px] border-[1.5px] border-[#e8d3b6] bg-[#fbf0da] py-[16px] pr-[18px] pl-[20px] md:flex-row md:items-center">
          <Image src="/figma/icon-warning.svg" alt="" width={20} height={20} className="shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
            <h2 className="text-[15px] font-semibold text-[#6b4e0f]">No account needed</h2>
            <p className="font-mono text-[14px] font-medium text-[#6b4e0f]">
              Your times save to this link as you go. No password, no sign-up.
            </p>
            <p className="text-[12px] text-[#876729]">
              Bookmark this link. Without an account it is the only way back to your event.
            </p>
          </div>
          {/* Email: opens their own email app with the link. Account: sign up, then come back here. */}
          <div className="flex shrink-0 items-center gap-[10px]">
            <a href={eventEmailHref({ title, shareLink: `${window.location.origin}/event/${eventId}` })} className="rounded-[8px] border border-[#c9a867] bg-white px-[18px] py-[11px] text-[13px] font-medium whitespace-nowrap text-[#6b4e0f] hover:bg-[#fdf8ee]">
              Email It to Me
            </a>
            <Link href={signUpHref(eventId)} className="rounded-[8px] bg-[#6b4e0f] px-[18px] py-[11px] text-[13px] font-medium whitespace-nowrap text-white hover:bg-[#563e0b]">
              Create a Free Account
            </Link>
          </div>
        </section>
      )}

      <div className="flex w-full flex-col gap-[12px] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
          <h1 className="text-[30px] font-semibold text-[#1a1d29]">{title}</h1>
          <p className="text-[14px] text-[#5e6471]">{eventSummary(grid, event)}</p>
        </div>
        <p className="self-start rounded-full bg-[#e4f0e8] px-[14px] py-[8px] text-[13px] font-medium whitespace-nowrap text-[#2a7047] sm:self-center">
          {peopleSoFar(marked.length)}
        </p>
      </div>

      {!identity ? (
        <form
          onSubmit={handleStart}
          className="flex w-full flex-col gap-[16px] rounded-[12px] border-[1.6px] border-[#2f7d4f] bg-[#e9f3ec] py-[18px] pr-[18px] pl-[20px] md:flex-row md:items-center"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <h2 className="text-[17px] font-semibold text-[#1a1d29]">
              Add your name to mark your times
            </h2>
            <p className="text-[13px] text-[#5e6471]">
              So the others know whose availability is whose. No password, no
              account - you can close this tab and come back with the link.
            </p>
            {nameError && (
              <p role="alert" className="text-[13px] text-red-700">
                {nameError}
              </p>
            )}
          </div>
          <label htmlFor="guest-name" className="sr-only">
            Your name
          </label>
          <input
            id="guest-name"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Your name"
            maxLength={100}
            autoComplete="name"
            disabled={isStarting}
            className="h-[46px] w-full shrink-0 rounded-[8px] border border-[#dce5df] bg-white px-[15px] text-[14px] text-[#1a1d29] placeholder:text-[#5e6471] md:w-[220px]"
          />
          <button
            type="submit"
            disabled={isStarting}
            className="shrink-0 rounded-[8px] bg-[#2f7d4f] px-[20px] py-[13px] text-[14px] font-medium whitespace-nowrap text-white hover:bg-[#24603c] disabled:opacity-60"
          >
            {isStarting ? "Starting..." : "Start Marking"}
          </button>
        </form>
      ) : isEditingName ? (
        <form
          onSubmit={handleRename}
          className="flex w-full flex-col gap-[12px] rounded-[10px] bg-[#f4f8f5] px-[16px] py-[13px] sm:flex-row sm:items-center"
        >
          <label htmlFor="guest-rename" className="text-[14px] font-medium text-[#1a1d29]">
            Your name
          </label>
          <input
            id="guest-rename"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={100}
            autoComplete="name"
            autoFocus
            disabled={isRenaming}
            className="h-[38px] min-w-0 flex-1 rounded-[8px] border border-[#dce5df] bg-white px-[12px] text-[14px] text-[#1a1d29]"
          />
          {nameError && (
            <p role="alert" className="text-[13px] text-red-700">
              {nameError}
            </p>
          )}
          <div className="flex gap-[8px]">
            <button
              type="submit"
              disabled={isRenaming}
              className="rounded-[8px] bg-[#2f7d4f] px-[14px] py-[9px] text-[13px] font-medium text-white disabled:opacity-60"
            >
              {isRenaming ? "Saving..." : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsEditingName(false);
                setNameError("");
              }}
              className="rounded-[8px] border border-[#dce5df] bg-white px-[14px] py-[9px] text-[13px] font-medium text-[#1a1d29]"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <section className="flex w-full items-center gap-[12px] rounded-[10px] bg-[#f4f8f5] px-[16px] py-[13px]">
          <span
            aria-hidden="true"
            className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-[#2f7d4f] text-[11px] font-semibold text-white"
          >
            {initials(identity.name)}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-px">
            <p className="truncate text-[14px] font-medium text-[#1a1d29]">
              Filling this in as {identity.name}
            </p>
            <p className="text-[12px] text-[#5e6471]">
              Taken from the name you entered. Change it any time - it is a label, not an account.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setNameInput(identity.name);
              setNameError("");
              setIsEditingName(true);
            }}
            className="shrink-0 rounded-[8px] border border-[#dce5df] bg-white px-[14px] py-[9px] text-[13px] font-medium text-[#1a1d29] hover:bg-[#f8faf8]"
          >
            Change
          </button>
        </section>
      )}

      <div className="flex w-full flex-col items-start gap-[20px] lg:flex-row">
        <section className={PANEL}>
          <div className="flex flex-col gap-[3px]">
            <h2 className="text-[17px] font-semibold text-[#1a1d29]">Your availability</h2>
            <p className="text-[12px] text-[#5e6471]">
              {identity
                ? "Drag to paint the times you are free."
                : "Add your name above, then drag to paint."}
            </p>
          </div>

          <PaintGrid
            grid={grid}
            cells={myCells}
            locked={!identity}
            onChange={setDraft}
            onCommit={commit}
          />

          {!identity ? (
            <div className="flex items-center gap-[10px]">
              <Image src="/figma/icon-locked.svg" alt="" width={14} height={14} className="shrink-0" />
              <p className="text-[12px] text-[#5e6471]">Waiting for your name</p>
            </div>
          ) : (
            <div className="flex items-center gap-[10px] text-[12px] font-medium" aria-live="polite">
              {saveState === "error" ? (
                <>
                  <p className="text-red-700">{hoursMarked} - couldn&apos;t save</p>
                  <button
                    type="button"
                    onClick={() => void save(myCells)}
                    className="text-[#5e6471] underline hover:text-[#1a1d29]"
                  >
                    Try again
                  </button>
                </>
              ) : (
                <>
                  <p className="text-[#2a7047]">
                    {hoursMarked} - {saveState === "saving" ? "saving..." : "saved as you go"}
                  </p>
                  {myCells.size > 0 && (
                    <button
                      type="button"
                      onClick={() => commit(new Set())}
                      className="text-[#5e6471] hover:text-[#1a1d29]"
                    >
                      Clear
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {identity && (
            <div className="flex flex-col gap-[10px] border-t border-[#dce5df] pt-[12px]">
              <button
                type="button"
                aria-expanded={showManual}
                aria-controls="event-manual-entry"
                onClick={() => setShowManual((open) => !open)}
                className="self-start text-[12px] font-medium text-[#2a7047] underline-offset-2 hover:underline"
              >
                {showManual ? "Hide typed times" : "Can't drag? Add times by day"}
              </button>
              {showManual && (
                <div id="event-manual-entry">
                  <ManualEntry
                    grid={grid}
                    cells={myCells}
                    disabled={false}
                    onChange={commit}
                    variant="inline"
                    dayNameFormat="cccc d"
                  />
                </div>
              )}
            </div>
          )}
        </section>

        <section className={PANEL}>
          <div className="flex flex-col gap-[3px]">
            <h2 className="text-[17px] font-semibold text-[#1a1d29]">Everyone’s availability</h2>
            <p className="text-[12px] text-[#5e6471]">
              {identity
                ? "Darker means more people free at that time."
                : "Darker means more people free. You can see this without adding anything."}
            </p>
          </div>
          <HeatMap grid={grid} counts={counts} total={marked.length} />
        </section>

        <EventRail grid={grid} best={best} names={marked.map((person) => person.name)} />
      </div>
    </div>
  );
}
