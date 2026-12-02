"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { DateTime } from "luxon";
import { useMemo, useState, useSyncExternalStore, type ComponentProps, type FormEvent } from "react";
import ManualEntry from "@/components/availability/ManualEntry";
import PaintGrid from "@/components/event/PaintGrid";
import { rememberGuest, rememberOrganizer } from "@/components/event/useGuestIdentity";
import {
  buildGrid,
  cellsFromRanges,
  hoursLabel,
  rangesFromCells,
  timeLostBySlotChange,
  type SlotMinutes,
} from "@/lib/scheduling/event-grid";
import { getSupabase } from "@/lib/supabase/client";

const label = "text-[12px] font-medium text-[#1a1d29]";
const inputBox =
  "rounded-[8px] border border-[#dce5df] bg-white px-[14px] py-[12px] text-[14px] text-[#1a1d29] placeholder:text-[#5e6471]";

/** The Figma's 8:00 to 18:00, Monday to Sunday. */
const DAY_START_HOUR = 8;
const DAY_END_HOUR = 18;

const SLOT_SIZES: { value: SlotMinutes; label: string }[] = [
  { value: 60, label: "1 hour" },
  { value: 30, label: "30 minutes" },
  { value: 15, label: "15 minutes" },
];

/** Messages raised by create_public_event (010) that are safe to show. */
const KNOWN_ERRORS = [
  "Event name cannot be",
  "Invalid event dates",
  "An event can cover at most",
  "Invalid event hours",
  "Invalid slot size",
  "Invalid time zone",
];

const noSubscribe = () => () => {};

/** A select drawn like the Figma's (504:2): no native arrow, the Figma chevron. */
function Select({ children, ...props }: ComponentProps<"select">) {
  return (
    <span className="relative flex">
      <select {...props} className={`${inputBox} appearance-none pr-[36px] font-medium`}>
        {children}
      </select>
      <Image
        src="/figma/icon-chevron.svg"
        alt=""
        width={13}
        height={13}
        className="pointer-events-none absolute top-1/2 right-[14px] size-[13px] -translate-y-1/2"
      />
    </span>
  );
}

/** The visitor's own zone, so "9:00" means 9:00 where they are. */
function useTimeZone(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "America/Los_Angeles"
  );
}

/** This week (until it's the weekend) and the five after it, Monday to Sunday. */
function upcomingWeeks(zone: string) {
  const now = DateTime.now().setZone(zone);
  const first = now.weekday >= 6 ? now.startOf("week").plus({ weeks: 1 }) : now.startOf("week");
  return Array.from({ length: 6 }, (_, index) => {
    const monday = first.plus({ weeks: index });
    return {
      value: monday.toISODate() ?? "",
      label: `Week of ${monday.toFormat("MMMM d")}`,
      endDate: monday.plus({ days: 6 }).toISODate() ?? "",
    };
  });
}

/**
 * PB-01: the landing page's Availability Creator (Figma 504:2). Name the
 * event, paint your own times, then "Create & Copy Link" makes a no-account
 * event, adds you as its first guest, copies the share link and opens the
 * event page. The browser keeps your guest token and the private organizer
 * token, which is how the event page shows you your results link.
 */
export default function HeroCreator() {
  const router = useRouter();
  const zone = useTimeZone();
  const weeks = useMemo(() => upcomingWeeks(zone), [zone]);

  const [title, setTitle] = useState("");
  const [name, setName] = useState("");
  const [weekValue, setWeekValue] = useState<string | null>(null);
  const [slotMinutes, setSlotMinutes] = useState<SlotMinutes>(60);
  const [cells, setCells] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  // PB-11: typed entry for anyone who can't drag.
  const [showManual, setShowManual] = useState(false);

  // Until the visitor picks a week, use the first one for their zone.
  const week = weeks.find((option) => option.value === weekValue) ?? weeks[0];
  const grid = useMemo(
    () =>
      buildGrid({
        startDate: week.value,
        endDate: week.endDate,
        dayStartHour: DAY_START_HOUR,
        dayEndHour: DAY_END_HOUR,
        slotMinutes,
        timeZone: zone,
      }),
    [week, slotMinutes, zone]
  );

  /**
   * PB-12 AC 3: keep what's marked when the slot size changes. A coarser
   * size can't show part-filled slots (1-hour slots can't show 9:15), so
   * rather than silently dropping that time, stay on this size and say which
   * times don't fit.
   */
  function changeSlotSize(next: SlotMinutes) {
    const nextGrid = buildGrid({
      startDate: week.value,
      endDate: week.endDate,
      dayStartHour: DAY_START_HOUR,
      dayEndHour: DAY_END_HOUR,
      slotMinutes: next,
      timeZone: zone,
    });
    const lost = timeLostBySlotChange(grid, cells, nextGrid);
    if (lost.length > 0) {
      const shown = lost.slice(0, 3).join(", ") + (lost.length > 3 ? ` and ${lost.length - 3} more` : "");
      const names: Record<SlotMinutes, string> = { 60: "1-hour", 30: "30-minute", 15: "15-minute" };
      return setError(`${names[next]} slots can't show ${shown}. Change or clear ${lost.length === 1 ? "that time" : "those times"} first.`);
    }
    setError("");
    setCells(cellsFromRanges(nextGrid, rangesFromCells(grid, cells)));
    setSlotMinutes(next);
  }

  async function handleCreate(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!title.trim()) return setError("Say what you're scheduling.");
    if (!name.trim()) return setError("Add your name, so people know whose times are whose.");

    setCreating(true);
    setError("");
    const supabase = getSupabase();

    const created = await supabase.rpc("create_public_event", {
      p_title: title.trim(),
      p_start_date: week.value,
      p_end_date: week.endDate,
      p_day_start_hour: DAY_START_HOUR,
      p_day_end_hour: DAY_END_HOUR,
      p_slot_minutes: slotMinutes,
      p_time_zone: zone,
    });
    const event = created.data as { event_id?: string; organizer_token?: string } | null;
    if (created.error || !event?.event_id || !event.organizer_token) {
      const message = created.error?.message ?? "";
      if (!KNOWN_ERRORS.some((text) => message.includes(text))) {
        console.error("Creating event failed:", created.error ?? created.data);
      }
      setError(
        KNOWN_ERRORS.some((text) => message.includes(text))
          ? `${message}.`
          : "The event wasn't created. Try again."
      );
      setCreating(false);
      return;
    }
    // The organizer link matters most, so keep it even if adding you fails.
    rememberOrganizer(event.event_id, event.organizer_token);

    const guest = await supabase.rpc("submit_guest_response_secure", {
      p_event_id: event.event_id,
      p_guest_name: name.trim(),
    });
    const credentials = guest.data as { response_id?: string; guest_submission_token?: string } | null;
    if (!guest.error && credentials?.response_id && credentials.guest_submission_token) {
      rememberGuest(event.event_id, {
        responseId: credentials.response_id,
        token: credentials.guest_submission_token,
        name: name.trim(),
      });
      if (cells.size > 0) {
        const saved = await supabase.rpc("save_guest_availability", {
          p_response_id: credentials.response_id,
          p_guest_submission_token: credentials.guest_submission_token,
          p_ranges: rangesFromCells(grid, cells).map((range) => ({
            start_time: range.start.toISOString(),
            end_time: range.end.toISOString(),
          })),
        });
        if (saved.error) console.error("Saving your times failed:", saved.error);
      }
    } else {
      // The event exists; they can add their name on the event page.
      console.error("Adding you to the event failed:", guest.error ?? guest.data);
    }

    try {
      await navigator.clipboard.writeText(`${window.location.origin}/event/${event.event_id}`);
    } catch {
      // The event page shows the link to copy by hand.
    }
    router.push(`/event/${event.event_id}?created=1`);
  }

  return (
    <form
      onSubmit={handleCreate}
      className="flex w-full flex-col items-start gap-[16px] rounded-[16px] border border-[#dce5df] bg-white p-[26px] shadow-[0px_4px_8px_3px_rgba(20,32,26,0.06),0px_1px_3px_0px_rgba(20,32,26,0.08)]"
    >
      <label className="flex w-full flex-col items-start gap-[6px]">
        <span className={label}>What are you scheduling?</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Scrum 1 standup"
          maxLength={100}
          disabled={creating}
          className={`${inputBox} w-full`}
        />
      </label>

      <div className="flex w-full flex-wrap items-start gap-[10px]">
        <label className="flex min-w-[140px] flex-1 flex-col items-start gap-[6px]">
          <span className={label}>Your name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Riley Chen"
            maxLength={100}
            autoComplete="name"
            disabled={creating}
            className={`${inputBox} w-full`}
          />
        </label>
        <label className="flex flex-col items-start gap-[6px]">
          <span className={label}>Which week?</span>
          <Select
            value={week.value}
            onChange={(e) => {
              setWeekValue(e.target.value);
              setCells(new Set());
            }}
            disabled={creating}
          >
            {weeks.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col items-start gap-[6px]">
          <span className={label}>Slot size</span>
          <Select
            value={slotMinutes}
            onChange={(e) => changeSlotSize(Number(e.target.value) as SlotMinutes)}
            disabled={creating}
          >
            {SLOT_SIZES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <p className="text-[15px] font-semibold text-[#1a1d29]">Now drag across the times you are free</p>

      <PaintGrid grid={grid} cells={cells} locked={creating} onChange={setCells} onCommit={setCells} size="hero" />

      <div className="flex w-full flex-wrap items-center justify-between gap-[8px]">
        <p className="text-[12px] font-medium text-[#2a7047]">{hoursLabel(cells.size, slotMinutes)} marked</p>
        <button
          type="button"
          aria-expanded={showManual}
          aria-controls="hero-manual-entry"
          onClick={() => setShowManual((open) => !open)}
          className="text-[12px] font-medium text-[#2a7047] underline-offset-2 hover:underline"
        >
          {showManual ? "Hide typed times" : "Can't drag? Add times by day"}
        </button>
      </div>

      {showManual && (
        <div id="hero-manual-entry" className="w-full">
          <ManualEntry
            grid={grid}
            cells={cells}
            disabled={creating}
            onChange={setCells}
            variant="inline"
            dayNameFormat="cccc d"
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-[13px] text-[#8a1c1c]">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={creating}
        className="flex w-full items-center justify-center gap-[9px] rounded-[10px] bg-[#2f7d4f] py-[15px] hover:bg-[#24603c] disabled:opacity-60"
      >
        <Image src="/figma/icon-copy.svg" alt="" width={17} height={17} className="size-[17px]" />
        <span className="text-[16px] font-medium text-white">{creating ? "Creating..." : "Create & Copy Link"}</span>
      </button>

      <p className="w-full text-center text-[12px] text-[#5e6471]">
        No sign-up. Share the link and everyone adds their times on the same page.
      </p>
    </form>
  );
}
