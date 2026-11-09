import Link from "next/link";
import { loadPendingResponses } from "@/lib/polls/poll-data";
import {
  limitRows,
  waitingOnOthersRows,
  waitingOnYouRows,
  waitingTime,
  type PendingRow,
} from "@/lib/polls/pending";

/**
 * PB-16 — Pending responses (Figma node 6:130). Two groups, both kept to a few
 * rows so the card stays the Figma's size:
 *
 *   Waiting on you       open polls you haven't answered (AC 5)
 *   You're waiting on    people who haven't answered your open polls (AC 1)
 *
 * Each row says how long it has been waiting (AC 3) and drops off once the
 * answer is in (AC 2). With nothing in either group the card says so (AC 4).
 * Closed polls never show: they take no more answers.
 */
export default async function PendingResponses() {
  const data = await loadPendingResponses();
  const now = new Date();
  const mine = data ? waitingOnYouRows(data) : [];
  const theirs = data ? waitingOnOthersRows(data) : [];

  return (
    <section className="h-full min-h-[316px] rounded-2xl border border-[#e5e7eb] bg-surface-card p-6" aria-labelledby="pending-responses-heading">
      <h2 id="pending-responses-heading" className="text-xl font-semibold text-ink">
        Pending responses
      </h2>

      {!data ? (
        <p role="alert" className="mt-5 text-sm text-ink-muted">
          Pending responses couldn&apos;t be loaded. Refresh to try again.
        </p>
      ) : mine.length === 0 && theirs.length === 0 ? (
        <div className="mt-5">
          <p className="text-sm font-medium text-ink">Nothing outstanding</p>
          <p className="mt-1 text-sm text-ink-muted">
            Everyone has answered your polls, and no polls are waiting on you.
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {mine.length > 0 && <Group label="Waiting on you" rows={mine} now={now} />}
          {theirs.length > 0 && <Group label="You're waiting on" rows={theirs} now={now} />}
        </div>
      )}
    </section>
  );
}

function Group({ label, rows, now }: { label: string; rows: PendingRow[]; now: Date }) {
  const { shown, more } = limitRows(rows);
  return (
    <div>
      <h3 className="text-[11px] font-semibold tracking-[1px] text-ink-muted uppercase">{label}</h3>
      <ul className="mt-2 space-y-3">
        {shown.map((row) => (
          <li key={row.key}>
            <Link href={row.href} className="group block rounded-md">
              <p className="text-sm font-medium text-ink group-hover:underline">
                {row.name} · <time dateTime={row.sentAt}>{waitingTime(row.sentAt, now)}</time>
              </p>
              <p className="mt-1 truncate text-sm text-ink-muted">{row.detail}</p>
            </Link>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="mt-2 text-xs text-ink-muted">+ {more} more</p>}
    </div>
  );
}
