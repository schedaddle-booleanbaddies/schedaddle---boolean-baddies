"use client";

import {
  googleCalendarUrl,
  icsFile,
  outlookCalendarUrl,
  type CalendarEventDetails,
} from "@/lib/calendar/calendar-links";

type AddToCalendarProps = {
  event: CalendarEventDetails;
  /** Name of the downloaded .ics file. */
  filename: string;
};

const BUTTON =
  "flex flex-1 items-center justify-center rounded-[8px] border border-[#dce5df] bg-white px-[10px] py-[7px] text-[12px] font-medium text-[#1a1d29] hover:bg-[#f4f8f5]";

/**
 * PB-22: put a confirmed time on the calendar the person actually uses —
 * Google Calendar, Outlook, or an .ics file for everything else. The .ics is
 * built on click rather than at render, so its DTSTAMP can't differ between
 * the server and the browser.
 */
export default function AddToCalendar({ event, filename }: AddToCalendarProps) {
  function downloadIcs() {
    const url = URL.createObjectURL(new Blob([icsFile(event)], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-[7px] border-t border-[#c7e0d1] pt-[12px]">
      <h3 className="text-[10px] font-semibold tracking-[0.9px] text-[#2a7047]">ADD TO CALENDAR</h3>
      <div className="flex flex-wrap gap-[8px]">
        <a href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" className={BUTTON}>
          Google
        </a>
        <a href={outlookCalendarUrl(event)} target="_blank" rel="noopener noreferrer" className={BUTTON}>
          Outlook
        </a>
      </div>
      <button type="button" onClick={downloadIcs} className={BUTTON}>
        Download .ics
      </button>
    </div>
  );
}
