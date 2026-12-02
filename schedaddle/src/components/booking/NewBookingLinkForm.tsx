"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState, type ReactNode } from "react";
import type { CreateBookingLinkResult } from "@/app/(app)/availability/booking-links/new/actions";
import { displayAddress } from "@/lib/booking/address";
import { isValidSlug, slugify } from "@/lib/booking/slots";
import BookingLinkCreated from "./BookingLinkCreated";

type Action = (previous: CreateBookingLinkResult, formData: FormData) => Promise<CreateBookingLinkResult>;

const SECTION =
  "flex flex-col gap-[16px] rounded-[12px] bg-[#f4f8f5] px-[20px] py-[24px] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)] sm:px-[26px]";
const FIELD = "flex min-w-0 flex-1 flex-col gap-[7px]";
const LABEL = "text-[13px] font-medium text-[#1a1d29]";
const CONTROL =
  "w-full appearance-none rounded-[8px] border border-[#dce5df] bg-white px-[14px] py-[12px] text-[14px] text-[#1a1d29] focus:border-[#2f7d4f] focus:outline-none";

const LENGTHS = [15, 30, 45, 60];
const BUFFERS = [0, 5, 10, 15, 30];
const DAILY_LIMITS = [1, 2, 3, 4, 5, 6, 8];
const HORIZONS = [7, 14, 30, 60];

/** A select drawn like the Figma's, as in CreatePollForm. */
function Select({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return (
    <div className="relative">
      <select {...props} className={`${CONTROL} pr-[36px]`}>
        {children}
      </select>
      <Image
        src="/figma/icon-chevron-down.svg"
        alt=""
        width={14}
        height={14}
        className="pointer-events-none absolute top-1/2 right-[14px] -translate-y-1/2"
      />
    </div>
  );
}

/** Figma 476:174 / 476:179 — a radio drawn as a card. */
function HoursOption({
  selected,
  disabled,
  title,
  detail,
}: {
  selected: boolean;
  disabled?: boolean;
  title: string;
  detail: ReactNode;
}) {
  return (
    <div
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      className={`flex w-full items-center gap-[12px] rounded-[8px] px-[14px] py-[12px] ${
        selected ? "border-[1.5px] border-[#2f7d4f] bg-[#e9f3ec]" : "border border-[#dce5df] bg-white"
      } ${disabled ? "opacity-60" : ""}`}
    >
      <Image
        src={selected ? "/figma/booking-radio-on.svg" : "/figma/booking-radio-off.svg"}
        alt=""
        width={18}
        height={18}
        className="size-[18px] shrink-0"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <span className="text-[14px] font-medium text-[#1a1d29]">{title}</span>
        <span className="text-[12px] text-[#5e6471]">{detail}</span>
      </span>
    </div>
  );
}

/**
 * New Booking Link (Figma 476:2) and "Booking link created" (Figma 525:2).
 * PB-09 AC 1. The link offers the member's saved weekly availability.
 * PB-13: the guardrails, including the switch that hides times clashing with
 * the host's shifts or calendar (AC 4). Custom hours per link aren't built
 * yet, so that option is shown but can't be chosen.
 */
export default function NewBookingLinkForm({
  origin,
  handle,
  availabilitySummary,
  hasAvailability,
  action,
}: {
  /** e.g. "http://localhost:3000" */
  origin: string;
  /** e.g. "riley", from get_my_booking_links */
  handle: string;
  /** e.g. "Tue, Thu and Sat, mostly afternoons - 24 hours this week" */
  availabilitySummary: string;
  /** AC 1 needs saved availability; without it the form explains instead. */
  hasAvailability: boolean;
  action: Action;
}) {
  const router = useRouter();
  const [name, setName] = useState("30 min chat");
  const [slug, setSlug] = useState("30min");
  const [slugEdited, setSlugEdited] = useState(false);
  const [blockConflicts, setBlockConflicts] = useState(true);
  const [result, submit, saving] = useActionState(action, null);
  const [dismissed, setDismissed] = useState<CreateBookingLinkResult>(null);

  const prefix = `${displayAddress(origin)}/book/${handle}/`;
  const problem = !name.trim()
    ? "Give the link a name."
    : !isValidSlug(slug)
      ? "The address can only use lowercase letters, numbers and single dashes."
      : !hasAvailability
        ? "Add your availability first: booking links offer those hours."
        : null;

  const created = result?.ok && result !== dismissed ? result : null;
  const path = created ? `/book/${created.handle}/${created.slug}` : "";

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (problem || saving) return;
          const formData = new FormData(event.currentTarget);
          startTransition(() => submit(formData));
        }}
        className="flex flex-col gap-[22px]"
      >
        <section aria-labelledby="link-details" className={SECTION}>
          <h2 id="link-details" className="text-[18px] font-semibold text-[#1a1d29]">
            Link Details
          </h2>
          <div className="flex flex-col gap-[16px] md:flex-row">
            <label className={FIELD}>
              <span className={LABEL}>Link name</span>
              <input
                name="name"
                required
                maxLength={80}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (!slugEdited) setSlug(slugify(event.target.value));
                }}
                className={CONTROL}
              />
            </label>
            <label className={FIELD}>
              <span className={LABEL}>Length</span>
              <Select name="duration" defaultValue="30">
                {LENGTHS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <label className={FIELD}>
            <span className={LABEL}>Public address</span>
            <span className={`${CONTROL} flex items-center font-mono focus-within:border-[#2f7d4f]`}>
              <span className="shrink-0 text-[#5e6471]">{prefix}</span>
              <input
                name="slug"
                required
                maxLength={40}
                value={slug}
                onChange={(event) => {
                  setSlugEdited(true);
                  setSlug(event.target.value.toLowerCase().replace(/\s+/g, "-"));
                }}
                aria-label="Link address"
                className="min-w-0 flex-1 bg-transparent text-[#2c4a66] outline-none"
              />
            </span>
          </label>
        </section>

        <section aria-labelledby="which-hours" className={SECTION}>
          <div className="flex flex-col gap-[3px]">
            <h2 id="which-hours" className="text-[18px] font-semibold text-[#1a1d29]">
              Which Hours to Offer
            </h2>
            <p className="text-[13px] text-[#5e6471]">Booking links read from the same availability your team polls use.</p>
          </div>
          <div role="radiogroup" aria-labelledby="which-hours" className="flex flex-col gap-[16px]">
            <HoursOption
              selected
              title="My availability"
              detail={
                hasAvailability ? (
                  availabilitySummary
                ) : (
                  <>
                    No availability saved yet.{" "}
                    <Link href="/availability/edit" className="font-medium text-[#2a7047] underline">
                      Add your availability
                    </Link>
                  </>
                )
              }
            />
            <HoursOption
              selected={false}
              disabled
              title="Custom hours for this link only"
              detail="Pick different hours that apply only here (coming soon)"
            />
          </div>
        </section>

        <section aria-labelledby="guardrails" className={SECTION}>
          <div className="flex flex-col gap-[3px]">
            <h2 id="guardrails" className="text-[18px] font-semibold text-[#1a1d29]">
              Guardrails
            </h2>
            <p className="text-[13px] text-[#5e6471]">Stops the link filling your day with back-to-back meetings.</p>
          </div>
          <div className="flex flex-col gap-[16px] md:flex-row">
            <label className={FIELD}>
              <span className={LABEL}>Buffer between meetings</span>
              <Select name="buffer" defaultValue="10">
                {BUFFERS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes === 0 ? "No buffer" : `${minutes} minutes`}
                  </option>
                ))}
              </Select>
            </label>
            <label className={FIELD}>
              <span className={LABEL}>Most per day</span>
              <Select name="maxPerDay" defaultValue="4">
                <option value="none">No limit</option>
                {DAILY_LIMITS.map((count) => (
                  <option key={count} value={count}>
                    {count} {count === 1 ? "booking" : "bookings"}
                  </option>
                ))}
              </Select>
            </label>
            <label className={FIELD}>
              <span className={LABEL}>Bookable up to</span>
              <Select name="horizon" defaultValue="30">
                {HORIZONS.map((days) => (
                  <option key={days} value={days}>
                    {days} days ahead
                  </option>
                ))}
              </Select>
            </label>
          </div>
          {/* Figma 476:207 — PB-13 AC 4. */}
          <div className="flex items-center gap-[12px]">
            {blockConflicts && <input type="hidden" name="blockConflicts" value="on" />}
            <button
              type="button"
              role="switch"
              aria-checked={blockConflicts}
              aria-labelledby="clash-label"
              onClick={() => setBlockConflicts((on) => !on)}
              className={`flex h-[24px] w-[42px] shrink-0 items-center rounded-[12px] px-[3px] transition-colors ${
                blockConflicts ? "justify-end bg-[#2f7d4f]" : "justify-start bg-[#dce5df]"
              }`}
            >
              <span className="size-[18px] rounded-full bg-white" />
            </button>
            <span id="clash-label" className="text-[13px] text-[#5e6471]">
              Block slots that clash with a shift or a calendar event
            </span>
          </div>
        </section>

        {(problem || (result && !result.ok)) && (
          <p role="alert" className="text-right text-[13px] text-[#9c3a37]">
            {result && !result.ok ? result.message : problem}
          </p>
        )}

        <div className="flex justify-end gap-[12px] pt-[4px]">
          <Link
            href="/availability"
            className="rounded-[8px] border border-[#dce5df] bg-white px-[22px] py-[13px] text-[14px] font-medium text-[#1a1d29] hover:bg-[#f4f8f5]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={Boolean(problem) || saving}
            className="rounded-[8px] bg-[#2f7d4f] px-[22px] py-[13px] text-[14px] font-medium text-white hover:bg-[#24603c] disabled:cursor-not-allowed disabled:bg-[#b9c6bd]"
          >
            {saving ? "Creating…" : "Create Link"}
          </button>
        </div>
      </form>

      {created && (
        <BookingLinkCreated
          url={`${origin}${path}`}
          path={path}
          summary={`${created.name}, ${availabilitySummary.split(" - ")[0]}, ${
            created.bufferMinutes ? `${created.bufferMinutes} minute buffer` : "no buffer"
          }.`}
          blockConflicts={created.blockConflicts}
          onDone={() => {
            setDismissed(created);
            router.push("/availability");
          }}
        />
      )}
    </>
  );
}
