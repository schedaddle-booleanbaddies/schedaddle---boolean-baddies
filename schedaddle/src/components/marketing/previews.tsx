import Image from "next/image";
import {
  DAYS, PREVIEW_TIMES, PREVIEW_MARKED, PREVIEW_HOURS,
  ROTA, ROTA_DAYS, TEAM_MEMBERS,
} from "./data";

/**
 * The six preview mocks inside the feature cards.
 * Transcribed from Figma nodes 680:2, 672:34, 673:18, 673:55, 674:20, 674:69.
 * Decorative — every one is aria-hidden.
 */

const card =
  "rounded-[12px] border border-[#dce5df] bg-white shadow-[0px_8px_24px_0px_rgba(20,26,46,0.08)]";
const avatar =
  "flex size-[28px] shrink-0 items-center justify-center rounded-[999px] bg-[#e4f0e8] text-[12px] leading-[16px] font-medium text-[#2a7047]";
const pillGhost =
  "shrink-0 rounded-[999px] border border-[#dce5df] bg-white px-[16px] py-[8px] text-[13px] leading-[18px] font-medium text-[#1a1d29]";
const pillBrand =
  "shrink-0 rounded-[999px] border border-[#2f7d4f] bg-[#2f7d4f] px-[16px] py-[8px] text-[13px] leading-[18px] font-medium text-white";

/** node 680:2 — 384 wide, p-18, its own 8-row dataset totaling 18 hours. */
export function PollPreview() {
  return (
    <div aria-hidden className={`${card} flex w-[384px] flex-col items-start gap-[12px] p-[18px]`}>
      <div className="flex w-full flex-col gap-[2px]">
        <p className="text-[13px] leading-[18px] font-semibold text-[#1a1d29]">
          Scrum 1 standup · Week of April 20
        </p>
        <p className="text-[11px] leading-[15px] text-[#5e6471]">
          Drag across the times you are free
        </p>
      </div>

      <div className="flex flex-col items-start gap-[4px]">
        <div className="flex items-start gap-[4px]">
          <div className="h-[24px] w-[26px] shrink-0" />
          {DAYS.map((d) => (
            <div key={d.date} className="flex h-[24px] w-[42px] shrink-0 flex-col items-center">
              <span className="text-[9px] leading-[11px] font-medium text-[#5e6471]">{d.label}</span>
              <span className="text-[11px] leading-[13px] font-semibold text-[#1a1d29]">{d.date}</span>
            </div>
          ))}
        </div>
        {PREVIEW_TIMES.map((t, ti) => (
          <div key={t} className="flex items-center gap-[4px]">
            <div className="flex h-[22px] w-[26px] shrink-0 items-center">
              <span className="text-[9px] leading-[12px] text-[#5e6471]">{t}</span>
            </div>
            {DAYS.map((d, di) => (
              <div
                key={d.date}
                className={`h-[22px] w-[42px] shrink-0 rounded-[5px] border ${
                  PREVIEW_MARKED[ti].includes(di)
                    ? "border-[#5fa97a] bg-[#7fc894]"
                    : "border-[#dce5df] bg-white"
                }`}
              />
            ))}
          </div>
        ))}
      </div>

      <div className="flex w-full items-center text-[11px] leading-[15px] font-medium">
        <span className="min-w-px flex-1 text-[#2a7047]">{PREVIEW_HOURS} hours marked</span>
        <span className="shrink-0 text-[#5e6471]">Share link →</span>
      </div>
    </div>
  );
}

/** node 672:34 — pills 50×30, bg #6bcf7f, empty #f4f8f5. */
export function RotaPreview() {
  return (
    <div aria-hidden className={`${card} flex flex-col items-start gap-[10px] p-[20px]`}>
      <p className="text-[13px] leading-[18px] font-medium text-[#5e6471]">
        Week of April 20 · Front of house
      </p>
      <div className="flex items-center gap-[6px]">
        <div className="h-[16px] w-[64px] shrink-0" />
        {ROTA_DAYS.map((d) => (
          <div key={d} className="flex h-[16px] w-[50px] shrink-0 justify-center">
            <span className="text-[11px] leading-[16px] font-medium text-[#5e6471]">{d}</span>
          </div>
        ))}
      </div>
      {ROTA.map((p) => (
        <div key={p.name} className="flex items-center gap-[6px]">
          <span className="h-[16px] w-[64px] shrink-0 text-[13px] leading-[16px] font-medium text-[#1a1d29]">
            {p.name}
          </span>
          {ROTA_DAYS.map((d, i) =>
            p.on.includes(i) ? (
              <div key={d} className="flex h-[30px] w-[50px] shrink-0 items-center justify-center rounded-[6px] bg-[#6bcf7f]">
                {/* PB-25: dark ink, not white: white on this green is 1.9:1, ink is 8.7:1. */}
                <span className="text-[11px] leading-[14px] font-medium text-[#1a1d29]">9–1</span>
              </div>
            ) : (
              <div key={d} className="h-[30px] w-[50px] shrink-0 rounded-[6px] bg-[#f4f8f5]" />
            )
          )}
        </div>
      ))}
    </div>
  );
}

/** node 673:18 — 360 wide. */
export function SwapPreview() {
  return (
    <div aria-hidden className={`${card} flex w-[360px] flex-col items-start gap-[12px] p-[20px]`}>
      <div className="flex items-center gap-[10px]">
        <span className={avatar}>M</span>
        <div className="flex flex-col items-start">
          <p className="text-[14px] leading-[20px] font-semibold text-[#1a1d29]">
            Maya wants to swap with you
          </p>
          <p className="text-[12px] leading-[16px] text-[#5e6471]">
            Reason: dentist appointment
          </p>
        </div>
      </div>

      <div className="flex w-full items-center gap-[10px]">
        {[
          { who: "Maya’s shift", when: "Tue 21 · 09:00–13:00" },
          { who: "Your shift", when: "Thu 23 · 14:00–18:00" },
        ].map((s, i) => (
          <div key={s.who} className="contents">
            {i === 1 && (
              <span className="shrink-0 text-[18px] leading-[24px] font-medium text-[#2a7047]">⇄</span>
            )}
            <div className="flex min-w-px flex-1 flex-col items-start gap-[2px] rounded-[8px] bg-[#f4f8f5] px-[12px] py-[10px]">
              <span className="text-[11px] leading-[14px] font-medium text-[#5e6471]">{s.who}</span>
              <span className="text-[13px] leading-[18px] font-semibold text-[#1a1d29]">{s.when}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="flex w-full items-center justify-end gap-[8px]">
        <span className="min-w-px flex-1 text-[12px] leading-[16px] text-[#5e6471]">
          Manager approval pending
        </span>
        <span className={pillGhost}>Decline</span>
        <span className={pillBrand}>Approve</span>
      </div>
    </div>
  );
}

/** node 673:55 — 360 wide. */
export function AnnouncementPreview() {
  return (
    <div aria-hidden className={`${card} flex w-[360px] flex-col items-start gap-[12px] p-[20px]`}>
      <div className="flex w-full items-center gap-[10px]">
        <span className={avatar}>RC</span>
        <div className="flex min-w-px flex-1 flex-col items-start">
          <p className="text-[14px] leading-[20px] font-semibold text-[#1a1d29]">
            Riley Chen · Manager
          </p>
          <p className="text-[12px] leading-[16px] text-[#5e6471]">Posted 2h ago</p>
        </div>
        <span className="shrink-0 rounded-[999px] bg-[#e4f0e8] px-[10px] py-[3px] text-[12px] leading-[16px] font-medium text-[#2a7047]">
          Pinned
        </span>
      </div>

      <p className="w-full text-[14px] leading-[20px] text-[#1a1d29]">
        Closing early Friday for inventory. Last shift ends at 18:00, so please
        plan pickups and closing tasks around it. Thanks all!
      </p>

      <div className="flex items-center gap-[8px]">
        <span className="flex items-start">
          {["M", "J", "P"].map((i, n) => (
            <span
              key={i}
              className="flex size-[24px] items-center justify-center rounded-[999px] border-2 border-white bg-[#e4f0e8] text-[12px] leading-[16px] font-medium text-[#2a7047]"
              style={{ marginRight: n < 2 ? -6 : 0 }}
            >
              {i}
            </span>
          ))}
        </span>
        <span className="text-[12px] leading-[16px] font-medium text-[#5e6471]">
          3 replies · Seen by 11
        </span>
      </div>
    </div>
  );
}

/** node 674:20 — 360 wide. */
export function TeamPreview() {
  return (
    <div aria-hidden className={`${card} flex w-[360px] flex-col items-start gap-[12px] p-[20px]`}>
      <div className="flex w-full items-center">
        <p className="min-w-px flex-1 text-[14px] leading-[20px] font-semibold text-[#1a1d29]">
          Front of house · 4 members
        </p>
        <span className={pillBrand}>Invite</span>
      </div>

      {TEAM_MEMBERS.map((m) => (
        <div key={m.name} className="flex w-full items-center gap-[10px] py-[6px]">
          <span className={avatar}>{m.initials}</span>
          <span className="min-w-px flex-1 text-[14px] leading-[20px] font-medium text-[#1a1d29]">
            {m.name}
          </span>
          <span
            className={`shrink-0 rounded-[999px] px-[10px] py-[3px] text-[12px] leading-[16px] font-medium ${
              m.role === "Admin" ? "bg-[#e4f0e8] text-[#2a7047]" : "bg-[#f4f8f5] text-[#5e6471]"
            }`}
          >
            {m.role}
          </span>
        </div>
      ))}

      <div className="flex w-full items-center gap-[8px] rounded-[8px] bg-[#f4f8f5] px-[12px] py-[10px] text-[12px] leading-[16px]">
        <span className="min-w-px flex-1 font-medium whitespace-pre-wrap text-[#1a1d29]">
          Invite code  SCHD-4X9F
        </span>
        <span className="shrink-0 text-[#5e6471]">Expires in 24h</span>
      </div>
    </div>
  );
}

/** node 674:69 — 360 wide. */
export function CalendarPreview() {
  return (
    <div aria-hidden className={`${card} flex w-[360px] flex-col items-start gap-[12px] p-[20px]`}>
      <div className="flex w-full items-center gap-[10px]">
        <div className="relative size-[40px] shrink-0">
          <Image src="/figma/sync-tile.svg" alt="" width={40} height={40} className="absolute inset-0 size-[40px]" />
          <Image
            src="/figma/sync-gcal-logo.svg"
            alt=""
            width={17}
            height={17}
            className="absolute size-[16.667px]"
            style={{ left: 11.667, top: 11.667 }}
          />
          <span className="absolute left-0 w-[40px] text-center text-[6.25px] font-semibold text-[#4285f4]" style={{ top: 18.75 }}>
            31
          </span>
        </div>
        <div className="flex min-w-px flex-1 flex-col items-start">
          <p className="text-[14px] leading-[20px] font-semibold text-[#1a1d29]">
            Added to Google Calendar
          </p>
          <p className="text-[12px] leading-[16px] text-[#5e6471]">Synced just now</p>
        </div>
        <span className="flex size-[24px] shrink-0 items-center justify-center rounded-[999px] bg-[#6bcf7f] text-[13px] leading-[16px] font-semibold text-[#1a1d29]">
          ✓
        </span>
      </div>

      <div className="flex w-full items-center gap-[12px] rounded-[8px] bg-[#f4f8f5] px-[14px] py-[12px]">
        <span className="h-[40px] w-[4px] shrink-0 rounded-[2px] bg-[#2f7d4f]" />
        <div className="flex min-w-px flex-1 flex-col items-start gap-[2px]">
          <span className="text-[14px] leading-[20px] font-semibold text-[#1a1d29]">
            Front of house · Morning shift
          </span>
          <span className="text-[13px] leading-[18px] text-[#5e6471]">
            Thu, Apr 23 · 9:00 – 13:00
          </span>
        </div>
      </div>

      <div className="flex w-full items-center gap-[8px]">
        <span className="min-w-px flex-1 text-[12px] leading-[16px] text-[#5e6471]">
          Also syncs to Outlook and Apple Calendar
        </span>
        <span className={pillGhost}>Open event</span>
      </div>
    </div>
  );
}
