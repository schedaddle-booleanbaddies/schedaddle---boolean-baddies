"use client";

import Image from "next/image";
import Link from "next/link";
import { displayAddress } from "@/lib/booking/address";
import CopyLinkButton from "./CopyLinkButton";

/** "Booking link created" (Figma 525:2): the new link, ready to copy or preview. */
export default function BookingLinkCreated({
  url,
  path,
  summary,
  blockConflicts,
  onDone,
}: {
  url: string;
  path: string;
  /** e.g. "30 min chat, Tue, Thu and Sat, mostly afternoons, 10 minute buffer." */
  summary: string;
  /** Whether the link hides times that clash with shifts or the calendar (PB-13). */
  blockConflicts: boolean;
  onDone: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(26,29,41,0.45)] px-[16px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="link-created-title"
        className="flex w-full max-w-[520px] flex-col items-center gap-[16px] rounded-[16px] border border-[#e5e7eb] bg-white px-[24px] pt-[36px] pb-[30px] text-center shadow-[0px_4px_8px_3px_rgba(20,32,26,0.06),0px_1px_3px_0px_rgba(20,32,26,0.08)] sm:px-[32px]"
      >
        <span className="flex h-[52px] items-center justify-center rounded-full bg-[#e4f0e8] px-[13px]">
          <Image src="/figma/booking-created-check.svg" alt="" width={26} height={26} className="size-[26px]" />
        </span>
        <h2 id="link-created-title" className="text-[23px] font-semibold text-[#1a1d29]">
          Booking link created
        </h2>
        <p className="text-[14px] text-[#5e6471]">{summary}</p>

        <div className="flex w-full items-center justify-between gap-[12px] rounded-[10px] border-[1.5px] border-[#2f7d4f] bg-[#e9f3ec] py-[15px] pr-[15px] pl-[18px]">
          <span className="min-w-0 flex-1 truncate text-left font-mono text-[15px] font-medium text-[#2a7047]">
            {displayAddress(url)}
          </span>
          <CopyLinkButton url={url} variant="solid" />
        </div>

        <p className="flex w-full items-center gap-[9px] rounded-[9px] bg-[#f4f8f5] px-[15px] py-[13px] text-left text-[12px] text-[#5e6471]">
          <Image src="/figma/booking-created-info.svg" alt="" width={15} height={15} className="size-[15px] shrink-0" />
          Anyone with this link can book, no account needed.{" "}
          {blockConflicts
            ? "Times that are already booked or clash with a shift or your calendar are hidden automatically."
            : "Times that are already booked are hidden automatically."}
        </p>

        <div className="flex w-full gap-[12px] pt-[4px]">
          <Link
            href={path}
            target="_blank"
            className="flex flex-1 items-center justify-center rounded-[8px] border border-[#dce5df] bg-white py-[12px] text-[14px] font-medium text-[#1a1d29] hover:bg-[#f4f8f5]"
          >
            Preview Link
          </Link>
          <button
            type="button"
            onClick={onDone}
            autoFocus
            className="flex flex-1 items-center justify-center rounded-[8px] bg-[#2f7d4f] py-[12px] text-[14px] font-medium text-white hover:bg-[#24603c]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
