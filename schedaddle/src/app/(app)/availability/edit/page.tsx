import type { Metadata } from "next";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import AvailabilityInput from "@/components/availability/AvailabilityInput";
import LoadError from "@/components/availability/LoadError";
import { loadMyAvailability } from "@/lib/availability/availability-data";
import { hoursFor, slotMinutesFor } from "@/lib/availability/grid-input";
import { saveAvailability } from "./actions";

export const metadata: Metadata = { title: "Add Availability" };

/**
 * PB-02: edit the weekly hours saved to your account (AC 1, AC 3), on Add
 * Availability (Figma 56:2) with the PB-10 grid and PB-11 manual entry.
 */
export default async function EditAvailabilityPage() {
  const availability = await loadMyAvailability();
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
