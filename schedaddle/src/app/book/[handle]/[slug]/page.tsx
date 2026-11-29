import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import BookingPicker from "@/components/booking/BookingPicker";
import EventShell from "@/components/event/EventShell";
import { loadBookingPage } from "@/lib/booking/booking-data";
import { bookableSlots } from "@/lib/booking/slots";
import { zoneLabel } from "@/lib/booking/zone-label";
import { bookSlot, requestTime } from "./actions";

export const metadata: Metadata = { title: "Book a time" };

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/**
 * Public booking page (Figma 477:2, fully booked 509:2). PB-09 AC 2: anyone
 * with the link sees the host's free times, no account needed. PB-20: when
 * the link is fully booked, they can ask for a time instead.
 */
export default async function BookingPage({ params }: PageProps<"/book/[handle]/[slug]">) {
  const { handle, slug } = await params;
  const page = await loadBookingPage(handle, slug);
  if (page === "not-found") notFound();

  if (!page) {
    return (
      <EventShell>
        <section role="alert" className="mx-auto max-w-[540px] rounded-[16px] border border-[#dce5df] bg-white p-[32px] text-center">
          <h1 className="text-[20px] font-semibold text-[#1a1d29]">This booking page couldn&apos;t be loaded</h1>
          <p className="mt-[6px] text-[14px] text-[#676e7c]">Refresh the page to try again.</p>
        </section>
      </EventShell>
    );
  }

  const slots = bookableSlots(page.windows, page.timeZone, page.rules, page.busy, new Date());
  const firstName = page.hostName.split(/\s+/)[0];

  return (
    <EventShell>
      <div className="flex justify-center py-[8px] lg:py-[40px]">
        {/* Figma 477:59 */}
        <div className="flex w-full max-w-[940px] flex-col overflow-hidden rounded-[16px] border border-[#dce5df] bg-white shadow-[0px_4px_8px_3px_rgba(20,32,26,0.06),0px_1px_3px_0px_rgba(20,32,26,0.08)] lg:flex-row">
          {/* Host — Figma 477:60 */}
          <aside className="flex shrink-0 flex-col items-start gap-[14px] bg-[#f4f8f5] px-[30px] py-[34px] lg:w-[320px]">
            <span className="flex size-[56px] items-center justify-center rounded-full bg-[#2f7d4f] text-[19px] font-semibold text-white">
              {initials(page.hostName)}
            </span>
            <p className="text-[15px] text-[#676e7c]">{page.hostName}</p>
            <h1 className="text-[26px] font-semibold text-[#1a1d29]">{page.name}</h1>
            <p className="flex items-center gap-[9px] text-[13px] text-[#676e7c]">
              <Image src="/figma/booking-host-clock.svg" alt="" width={16} height={16} className="size-[16px]" />
              {page.rules.durationMinutes} minutes
            </p>
            <p className="flex items-center gap-[9px] text-[13px] text-[#676e7c]">
              <Image src="/figma/booking-host-globe.svg" alt="" width={16} height={16} className="size-[16px]" />
              {zoneLabel(page.timeZone)}
            </p>
          </aside>

          <BookingPicker
            handle={page.handle}
            slug={page.slug}
            hostFirstName={firstName}
            horizonDays={page.rules.horizonDays}
            hostZone={page.timeZone}
            slots={slots.map((slot) => slot.toISOString())}
            action={bookSlot}
            requestAction={requestTime}
          />
        </div>
      </div>
    </EventShell>
  );
}
