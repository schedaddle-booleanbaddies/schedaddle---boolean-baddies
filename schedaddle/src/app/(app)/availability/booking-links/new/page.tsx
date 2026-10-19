import type { Metadata } from "next";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import LoadError from "@/components/availability/LoadError";
import NewBookingLinkForm from "@/components/booking/NewBookingLinkForm";
import { loadMyAvailability } from "@/lib/availability/availability-data";
import { formatHours, summarize, totalMinutes } from "@/lib/availability/weekly";
import { loadMyBookingLinks } from "@/lib/booking/booking-data";
import { publicOrigin } from "@/lib/booking/public-origin";
import { createBookingLink } from "./actions";

export const metadata: Metadata = { title: "New Booking Link" };

/** New Booking Link (Figma 476:2). PB-09 AC 1. */
export default async function NewBookingLinkPage() {
  const [availability, bookingLinks, origin] = await Promise.all([
    loadMyAvailability(),
    loadMyBookingLinks(),
    publicOrigin(),
  ]);

  return (
    <div className="flex min-h-screen flex-col gap-[22px] px-[24px] py-[32px] lg:p-[48px]">
      <AppHeader page="New Booking Link" trail={[{ label: "Availability", href: "/availability" }]} />

      <div className="flex flex-col gap-[5px]">
        <h1 className="text-[34px] font-semibold text-[#1a1d29]">New Booking Link</h1>
        <p className="text-[15px] text-[#676e7c]">
          People open your link and pick a slot. Only hours you marked free are offered.
        </p>
      </div>

      {!availability ? (
        <LoadError />
      ) : !bookingLinks ? (
        <section role="alert" className="rounded-[16px] border border-[#dce5df] bg-[#f4f8f5] p-[24px]">
          <h2 className="text-[20px] leading-[28px] font-semibold text-[#1a1d29]">
            We couldn&apos;t load booking links
          </h2>
          <p className="mt-[6px] text-[14px] text-[#676e7c]">
            Refresh the page to try again. If it keeps happening, the database may be missing migration 011.
          </p>
        </section>
      ) : (
        <NewBookingLinkForm
          origin={origin}
          handle={bookingLinks.handle}
          hasAvailability={availability.windows.length > 0}
          availabilitySummary={`${summarize(availability.windows)} - ${formatHours(
            totalMinutes(availability.windows),
          )} hours this week`}
          action={createBookingLink}
        />
      )}

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
