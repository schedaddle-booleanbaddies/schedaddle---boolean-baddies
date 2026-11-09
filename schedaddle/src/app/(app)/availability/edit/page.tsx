import type { Metadata } from "next";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import AvailabilityInput from "@/components/availability/AvailabilityInput";
import LoadError from "@/components/availability/LoadError";
import { loadMyAvailability } from "@/lib/availability/availability-data";
import { loadCalendarConflicts, type CalendarConflicts } from "@/lib/availability/calendar-conflicts";
import { busyFromStrings, toReferenceWeek } from "@/lib/availability/conflicts";
import { weekStartFor } from "@/lib/scheduling/schedule-week";
import { hoursFor, slotMinutesFor } from "@/lib/availability/grid-input";
import { saveAvailability } from "./actions";

export const metadata: Metadata = { title: "Add Availability" };

/**
 * PB-08: this week's busy times from the user's calendar, moved onto the
 * weekly grid's days so they show as conflicts. Null without a calendar.
 */
async function weeklyConflicts(timeZone: string): Promise<CalendarConflicts | null> {
  const monday = weekStartFor(undefined, timeZone);
  const conflicts = await loadCalendarConflicts(monday.toJSDate(), monday.plus({ weeks: 1 }).toJSDate(), timeZone);
  if (!conflicts) return null;

  const busy = toReferenceWeek(busyFromStrings(conflicts.busy), monday, timeZone);
  return {
    provider: conflicts.provider,
    busy: busy.map((range) => ({ start: range.start.toISOString(), end: range.end.toISOString() })),
  };
}

/**
 * PB-02: edit the weekly hours saved to your account (AC 1, AC 3), on Add
 * Availability (Figma 56:2) with the PB-10 grid and PB-11 manual entry.
 * PB-08: busy times from a connected calendar show as conflicts (Figma 593:2).
 */
export default async function EditAvailabilityPage() {
  const availability = await loadMyAvailability();
  const conflicts = availability ? await weeklyConflicts(availability.team.timeZone) : null;
  const page = availability && availability.windows.length > 0 ? "Edit Availability" : "Add Availability";

  return (
    <div className="flex min-h-screen flex-col gap-[24px] px-[24px] py-[32px] lg:px-[56px] lg:py-[48px]">
      <AppHeader page={page} trail={[{ label: "Availability", href: "/availability" }]} />

      {availability ? (
        <AvailabilityInput
          kind="weekly"
          {...hoursFor(availability.windows)}
          slotMinutes={slotMinutesFor(availability.windows)}
          timeZone={availability.team.timeZone}
          initialWindows={availability.windows}
          skipHref="/availability"
          calendarConflicts={conflicts}
          action={saveAvailability}
        />
      ) : (
        <LoadError />
      )}

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
