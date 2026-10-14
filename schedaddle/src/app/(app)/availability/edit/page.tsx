import type { Metadata } from "next";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import LoadError from "@/components/availability/LoadError";
import WeeklyAvailabilityForm from "@/components/availability/WeeklyAvailabilityForm";
import { loadMyAvailability } from "@/lib/availability/availability-data";
import { saveAvailability } from "./actions";

export const metadata: Metadata = { title: "Edit Availability" };

/** PB-02: edit the weekly availability saved to your account (AC 1, AC 3). */
export default async function EditAvailabilityPage() {
  const availability = await loadMyAvailability();

  return (
    <div className="flex min-h-screen flex-col px-[24px] py-[32px] lg:px-[56px] lg:py-[56px]">
      <AppHeader page="Edit Availability" />

      <div className="mt-[24px] flex flex-col gap-[5px]">
        <h1 className="text-[34px] font-semibold text-ink">
          {availability && availability.windows.length > 0 ? "Edit Availability" : "Add Availability"}
        </h1>
        <p className="text-[15px] text-ink-muted">
          Set your hours once. Team polls and booking links use them, so you don&apos;t enter them again.
        </p>
      </div>

      <div className="mt-[24px]">
        {availability ? (
          <WeeklyAvailabilityForm
            initial={availability.windows}
            timeZone={availability.team.timeZone}
            action={saveAvailability}
          />
        ) : (
          <LoadError />
        )}
      </div>

      <div className="flex-1" />
      <div className="mt-[32px]">
        <AppFooter />
      </div>
    </div>
  );
}
