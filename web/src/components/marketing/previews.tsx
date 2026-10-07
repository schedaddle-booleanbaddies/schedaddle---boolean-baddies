import HeroGrid from "./HeroGrid";
import { CheckIcon, SwapIcon } from "./icons";
import { MARKED_HOURS } from "./data";

/** Decorative mini-mocks for the feature gallery. All aria-hidden. */

const panel = "rounded-lg border border-line bg-white p-3 shadow-sm";

export function PollPreview() {
  return (
    <div className={panel} aria-hidden>
      <p className="text-[11px] font-semibold text-ink">
        Scrum 1 standup · Week of 20 April
      </p>
      <p className="mb-2 text-[9px] text-ink-muted">
        Drag across the times you are free
      </p>
      <HeroGrid compact />
      <div className="mt-2 flex items-center justify-between text-[9px]">
        <span className="font-medium text-brand">{MARKED_HOURS} hours marked</span>
        <span className="text-ink-muted">Share link →</span>
      </div>
    </div>
  );
}

const ROTA = [
  { name: "Maya", on: [0, 1, 3] },
  { name: "Jordan", on: [1, 2, 4] },
  { name: "Marcus", on: [0, 2, 3, 4] },
  { name: "Priya", on: [1, 3, 4] },
];
const COLS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export function RotaPreview() {
  return (
    <div className={panel} aria-hidden>
      <p className="mb-2 text-[11px] font-semibold text-ink">
        Week of 20 April · Front of house
      </p>
      <div className="grid grid-cols-[2.4rem_repeat(5,1fr)] gap-1">
        <span />
        {COLS.map((c) => (
          <span key={c} className="text-center text-[8px] text-ink-muted">
            {c}
          </span>
        ))}
        {ROTA.map((p) => (
          <div key={p.name} className="contents">
            <span className="text-[9px] font-medium text-ink">{p.name}</span>
            {COLS.map((c, i) => (
              <span
                key={c}
                className={
                  p.on.includes(i)
                    ? "rounded-[3px] border border-slot-marked-border bg-slot-marked py-[3px] text-center text-[7px] font-semibold text-brand-strong"
                    : "rounded-[3px] border border-line bg-white py-[3px]"
                }
              >
                {p.on.includes(i) ? "9–1" : ""}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SwapPreview() {
  return (
    <div className={panel} aria-hidden>
      <div className="flex items-start gap-2">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-[8px] font-semibold text-brand">
          M
        </span>
        <div>
          <p className="text-[10px] font-semibold text-ink">
            Maya wants to swap with you
          </p>
          <p className="text-[9px] text-ink-muted">Reason: dentist appointment</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex-1 rounded-md bg-surface-subtle p-2">
          <p className="text-[8px] text-ink-muted">Maya&rsquo;s shift</p>
          <p className="text-[9px] font-semibold text-ink">Tue 21 · 9a–1p</p>
        </div>
        <SwapIcon className="size-3 shrink-0 text-ink-muted" />
        <div className="flex-1 rounded-md bg-surface-subtle p-2">
          <p className="text-[8px] text-ink-muted">Your shift</p>
          <p className="text-[9px] font-semibold text-ink">Thu 23 · 2p–6p</p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[8px] text-ink-muted">Manager approval pending</span>
        <span className="flex shrink-0 gap-1">
          <span className="rounded-full border border-line px-2 py-[2px] text-[8px] text-ink">
            Decline
          </span>
          <span className="rounded-full bg-brand px-2 py-[2px] text-[8px] text-white">
            Approve
          </span>
        </span>
      </div>
    </div>
  );
}

export function AnnouncementPreview() {
  return (
    <div className={panel} aria-hidden>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-[8px] font-semibold text-brand">
            RC
          </span>
          <div>
            <p className="text-[10px] font-semibold text-ink">
              Riley Chen · Manager
            </p>
            <p className="text-[8px] text-ink-muted">Posted 2h ago</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-brand-subtle px-2 py-[2px] text-[8px] font-medium text-brand">
          Pinned
        </span>
      </div>
      <p className="mt-2 text-[9px] leading-relaxed text-ink">
        Closing early Friday for inventory. Last shift ends at 6pm, so please
        plan pickups and closing tasks around it. Thanks all!
      </p>
      <div className="mt-3 flex items-center gap-2">
        <span className="flex -space-x-1">
          {["M", "J", "P"].map((i) => (
            <span
              key={i}
              className="flex size-4 items-center justify-center rounded-full border border-white bg-surface-subtle text-[7px] text-ink"
            >
              {i}
            </span>
          ))}
        </span>
        <span className="text-[8px] text-ink-muted">3 replies · Seen by 11</span>
      </div>
    </div>
  );
}

const MEMBERS = [
  ["RC", "Riley Chen", "Admin"],
  ["M", "Maya Okafor", "Member"],
  ["J", "Jordan Lee", "Member"],
  ["P", "Priya Nair", "Member"],
];

export function TeamPreview() {
  return (
    <div className={panel} aria-hidden>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold text-ink">
          Front of house · 4 members
        </p>
        <span className="shrink-0 rounded-full bg-brand px-2 py-[2px] text-[8px] text-white">
          Invite
        </span>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {MEMBERS.map(([initials, name, role]) => (
          <li key={name} className="flex items-center gap-2 py-1.5">
            <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-[7px] text-ink">
              {initials}
            </span>
            <span className="flex-1 text-[9px] text-ink">{name}</span>
            <span
              className={
                role === "Admin"
                  ? "rounded-full bg-brand-subtle px-1.5 py-[1px] text-[7px] font-medium text-brand"
                  : "text-[8px] text-ink-muted"
              }
            >
              {role}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between gap-2 rounded-md bg-surface-subtle px-2 py-1.5">
        <span className="font-mono text-[8px] text-ink">Invite code SCHD-4X9F</span>
        <span className="shrink-0 text-[8px] text-ink-muted">Expires in 24h</span>
      </div>
    </div>
  );
}

export function CalendarPreview() {
  return (
    <div className={panel} aria-hidden>
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold text-ink">
            Added to Google Calendar
          </p>
          <p className="text-[8px] text-ink-muted">Synced just now</p>
        </div>
        <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-brand text-white">
          <CheckIcon className="size-2.5" />
        </span>
      </div>
      <div className="mt-3 border-l-2 border-brand bg-surface-subtle py-2 pl-2">
        <p className="text-[9px] font-semibold text-ink">
          Front of house · Morning shift
        </p>
        <p className="text-[8px] text-ink-muted">Thu 23 Apr · 9:00 – 13:00</p>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[8px] text-ink-muted">
          Also syncs to Outlook and Apple Calendar
        </span>
        <span className="shrink-0 rounded-full border border-line px-2 py-[2px] text-[8px] text-ink">
          Open event
        </span>
      </div>
    </div>
  );
}
