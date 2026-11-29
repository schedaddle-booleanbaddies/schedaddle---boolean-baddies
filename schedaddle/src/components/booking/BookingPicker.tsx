"use client";

import Image from "next/image";
import { DateTime } from "luxon";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { BookSlotResult, RequestTimeResult } from "@/app/book/[handle]/[slug]/actions";
import RequestTimeForm from "./RequestTimeForm";

type Action = (previous: BookSlotResult, formData: FormData) => Promise<BookSlotResult>;
type RequestAction = (previous: RequestTimeResult, formData: FormData) => Promise<RequestTimeResult>;

const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const INPUT =
  "w-full rounded-[8px] border border-[#dce5df] bg-white px-[13px] py-[11px] text-[13px] text-[#1a1d29] placeholder:text-[#676e7c] focus:border-[#2f7d4f] focus:outline-none";

/** The visitor's own time zone; the host's on the server, so the first render matches. */
function useVisitorZone(hostZone: string): string {
  return useSyncExternalStore(
    () => () => {},
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || hostZone,
    () => hostZone,
  );
}

/**
 * The picker half of the public booking page (Figma 477:81), and the "fully
 * booked" state (Figma 509:119). PB-09 AC 2 and AC 3: pick a highlighted
 * day, then a time, add your name and email, and confirm. PB-20: when
 * nothing is free, the visitor asks for a time instead.
 */
export default function BookingPicker({
  handle,
  slug,
  hostFirstName,
  horizonDays,
  hostZone,
  slots,
  action,
  requestAction,
}: {
  handle: string;
  slug: string;
  hostFirstName: string;
  horizonDays: number;
  hostZone: string;
  /** Bookable start times as ISO strings, earliest first. */
  slots: string[];
  action: Action;
  /** requestTime, for the fully booked state (PB-20). */
  requestAction: RequestAction;
}) {
  const router = useRouter();
  const zone = useVisitorZone(hostZone);
  const [result, submit, booking] = useActionState(action, null);

  // If the time was taken meanwhile, reload the times so it disappears.
  useEffect(() => {
    if (result && !result.ok) router.refresh();
  }, [result, router]);

  // Slots grouped by day in the visitor's zone.
  const byDay = useMemo(() => {
    const days = new Map<string, DateTime[]>();
    for (const iso of slots) {
      const time = DateTime.fromISO(iso).setZone(zone);
      const day = time.toISODate()!;
      days.set(day, [...(days.get(day) ?? []), time]);
    }
    return days;
  }, [slots, zone]);

  const firstDay = byDay.keys().next().value as string | undefined;
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const day = pickedDay && byDay.has(pickedDay) ? pickedDay : firstDay;
  const [pickedSlot, setPickedSlot] = useState<string | null>(null);
  const slot = pickedSlot && slots.includes(pickedSlot) ? pickedSlot : null;

  // Months are counted from the first bookable day, so picking a day never moves the calendar.
  const firstMonth = (firstDay ? DateTime.fromISO(firstDay, { zone }) : DateTime.now().setZone(zone)).startOf("month");
  const [monthOffset, setMonthOffset] = useState(0);
  const month = firstMonth.plus({ months: monthOffset });
  const lastMonth = DateTime.now().setZone(zone).plus({ days: horizonDays }).startOf("month");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const slotTime = slot ? DateTime.fromISO(slot).setZone(zone).toFormat("HH:mm") : null;
  const canConfirm = Boolean(slot && name.trim() && email.trim()) && !booking;

  // Monday-first month grid: blanks before the 1st, then each day.
  const leading = month.weekday - 1;
  const cells: (DateTime | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: month.daysInMonth! }, (_, index) => month.plus({ days: index })),
  ];
  const weeks: (DateTime | null)[][] = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-[26px] px-[20px] py-[30px] md:flex-row md:px-[28px]">
      {/* Calendar — Figma 477:82 */}
      <div className="flex shrink-0 flex-col gap-[12px]">
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-[#1a1d29]">{month.toFormat("MMMM yyyy")}</h2>
          {(monthOffset > 0 || month < lastMonth) && (
            <div className="flex gap-[4px]">
              <button
                type="button"
                aria-label="Previous month"
                disabled={monthOffset === 0}
                onClick={() => setMonthOffset((offset) => offset - 1)}
                className="size-[28px] rounded-full text-[16px] text-[#2f7d4f] hover:bg-[#e4f0e8] disabled:text-[#b4bfb8] disabled:hover:bg-transparent"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Next month"
                disabled={month >= lastMonth}
                onClick={() => setMonthOffset((offset) => offset + 1)}
                className="size-[28px] rounded-full text-[16px] text-[#2f7d4f] hover:bg-[#e4f0e8] disabled:text-[#b4bfb8] disabled:hover:bg-transparent"
              >
                ›
              </button>
            </div>
          )}
        </div>
        <div className="flex gap-[4px]" aria-hidden="true">
          {WEEKDAY_LETTERS.map((letter, index) => (
            <span key={index} className="flex h-[20px] w-[38px] items-center justify-center text-[11px] font-medium text-[#676e7c]">
              {letter}
            </span>
          ))}
        </div>
        <div role="grid" aria-label={month.toFormat("MMMM yyyy")} className="flex flex-col gap-[4px]">
          {weeks.map((week, row) => (
            <div key={row} role="row" className="flex gap-[4px]">
              {week.map((date, column) => {
                if (!date) return <span key={column} className="size-[38px]" />;
                const iso = date.toISODate()!;
                const bookable = byDay.has(iso);
                const selected = iso === day;
                return (
                  <button
                    key={iso}
                    type="button"
                    role="gridcell"
                    disabled={!bookable}
                    aria-selected={selected}
                    aria-label={`${date.toFormat("cccc, MMMM d")}${bookable ? "" : ", no times"}`}
                    onClick={() => {
                      setPickedDay(iso);
                      setPickedSlot(null);
                    }}
                    className={`flex size-[38px] items-center justify-center rounded-full text-[13px] ${
                      selected
                        ? "bg-[#2f7d4f] font-medium text-white"
                        : bookable
                          ? "bg-[#e4f0e8] font-medium text-[#2f7d4f] hover:bg-[#d3e8da]"
                          : "text-[#b4bfb8]"
                    }`}
                  >
                    {date.day}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Slots — Figma 477:169, or fully booked — Figma 509:119 */}
      {!day ? (
        <div className="flex min-w-0 flex-1 flex-col items-center gap-[12px] pt-[14px] text-center">
          <span className="flex h-[48px] items-center justify-center rounded-full bg-[#f1f4f2] px-[12px]">
            <Image src="/figma/booking-no-slots.svg" alt="" width={24} height={24} className="size-[24px]" />
          </span>
          <h2 className="text-[17px] font-semibold text-[#1a1d29]">{hostFirstName} is fully booked</h2>
          <p className="text-[13px] text-[#676e7c]">
            No free times in the next {horizonDays} days. Existing bookings have taken every slot this link offers.
          </p>
          <RequestTimeForm handle={handle} slug={slug} hostFirstName={hostFirstName} action={requestAction} />
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!canConfirm) return;
            const formData = new FormData(event.currentTarget);
            startTransition(() => submit(formData));
          }}
          className="flex min-w-0 flex-1 flex-col gap-[10px]"
        >
          <input type="hidden" name="handle" value={handle} />
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="startsAt" value={slot ?? ""} />

          <h2 className="text-[16px] font-semibold text-[#1a1d29]">
            {DateTime.fromISO(day, { zone }).toFormat("cccc, MMMM d")}
          </h2>
          <p className="text-[12px] text-[#676e7c]">Times shown in your timezone</p>

          {/* About five times show at once, as in the Figma; the rest scroll. */}
          <div role="radiogroup" aria-label="Times" className="-mr-[6px] flex max-h-[262px] flex-col gap-[10px] overflow-y-auto pr-[6px]">
            {(byDay.get(day) ?? []).map((time) => {
              const iso = time.toUTC().toISO()!;
              const selected = iso === slot;
              return (
                <button
                  key={iso}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPickedSlot(iso)}
                  className={`w-full rounded-[8px] px-[16px] py-[12px] text-[14px] font-medium ${
                    selected
                      ? "bg-[#2f7d4f] text-white"
                      : "border-[1.4px] border-[#b9d3c3] bg-white text-[#2f7d4f] hover:bg-[#f4f8f5]"
                  }`}
                >
                  {time.toFormat("HH:mm")}
                </button>
              );
            })}
          </div>

          {/* Your details — Figma 513:2 */}
          <fieldset className="flex flex-col gap-[10px] border-t border-[#dce5df] pt-[14px] pb-[2px]">
            <legend className="float-left mb-[10px] text-[13px] font-semibold text-[#1a1d29]">Your details</legend>
            <label className="clear-left flex flex-col gap-[6px]">
              <span className="text-[12px] font-medium text-[#1a1d29]">Name</span>
              <input
                name="name"
                required
                maxLength={100}
                autoComplete="name"
                placeholder="Jordan Kim"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={INPUT}
              />
            </label>
            <label className="flex flex-col gap-[6px]">
              <span className="text-[12px] font-medium text-[#1a1d29]">Email</span>
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={INPUT}
              />
            </label>
            <p className="text-[11px] text-[#676e7c]">Only {hostFirstName} sees these.</p>
          </fieldset>

          {result && !result.ok && (
            <p role="alert" className="text-[13px] text-[#9c3a37]">
              {result.message}
            </p>
          )}

          <button
            type="submit"
            disabled={!canConfirm}
            className="w-full rounded-[8px] bg-[#2f7d4f] px-[20px] py-[13px] text-[14px] font-medium text-white hover:bg-[#24603c] disabled:cursor-not-allowed disabled:bg-[#b9c6bd]"
          >
            {booking ? "Booking…" : slotTime ? `Confirm ${slotTime}` : "Pick a time"}
          </button>
        </form>
      )}
    </div>
  );
}
