import Image from "next/image";
import type { DateTime } from "luxon";
import { avatarTint, initialOf, languageName, postedLabel, type Announcement } from "@/lib/announcements/announcements";

/**
 * One post in the Announcements feed (Figma "Announcements"). PB-17.
 *
 * Reply and Contact Host in the Figma aren't part of PB-17's acceptance
 * criteria, so they aren't built yet.
 */
export default function AnnouncementCard({
  announcement,
  now,
  timeZone,
}: {
  announcement: Announcement;
  now: DateTime;
  timeZone: string;
}) {
  const { authorName, authorRole, title, body, second, createdAt } = announcement;

  return (
    <article className="flex gap-[16px] rounded-[12px] border border-[#dce5df] bg-[#f4f8f5] px-[20px] py-[20px] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]">
      <span
        aria-hidden="true"
        style={{ background: avatarTint(authorName) }}
        className="flex size-[32px] shrink-0 items-center justify-center rounded-full text-[13px] font-medium text-[#1a1d29]"
      >
        {initialOf(authorName)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[8px]">
        <p className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px] pt-[6px] text-[14px]">
          <span className="font-medium text-[#1a1d29]">
            {authorName}
            {authorRole === "manager" && " (Manager)"}
          </span>
          <span aria-hidden="true" className="text-[12px] text-[#676e7c]">
            ·
          </span>
          <time dateTime={createdAt} className="text-[12px] text-[#676e7c]">
            {postedLabel(createdAt, now, timeZone)}
          </time>
          {second && (
            <span className="rounded-full bg-[#e4f0e8] px-[8px] py-[2px] text-[10px] font-semibold tracking-[0.04em] text-[#2f7d4f]">
              EN + {second.language.toUpperCase()}
            </span>
          )}
        </p>
        {title && <h2 className="text-[16px] font-semibold text-[#1a1d29]">{title}</h2>}
        <p className="text-[16px] break-words whitespace-pre-line text-[#1a1d29]">{body}</p>
        {second && (
          <div lang={second.language} className="mt-[6px] flex flex-col gap-[10px]">
            <div className="flex items-center gap-[10px]">
              <span className="flex items-center gap-[6px] rounded-full border border-[#dce5df] bg-[#eef1ef] px-[8px] py-[2px] text-[10px] font-semibold tracking-[0.08em] text-[#676e7c] uppercase">
                <Image src="/figma/booking-host-globe.svg" alt="" width={11} height={11} />
                {languageName(second.language)}
              </span>
              <span aria-hidden="true" className="h-px flex-1 bg-[#dce5df]" />
            </div>
            <p className="text-[16px] break-words whitespace-pre-line text-[#1a1d29]">{second.body}</p>
          </div>
        )}
      </div>
    </article>
  );
}
