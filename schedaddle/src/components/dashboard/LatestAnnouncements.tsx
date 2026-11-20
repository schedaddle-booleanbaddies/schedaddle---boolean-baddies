import Link from "next/link";
import { DateTime } from "luxon";
import { postedLabel } from "@/lib/announcements/announcements";
import { loadTeamAnnouncements } from "@/lib/announcements/announcements-data";

/**
 * "Latest announcements" Dashboard card: the team's two newest posts (PB-17).
 * Off until the member turns it on in Customise (PB-14).
 */
export default async function LatestAnnouncements() {
  const data = await loadTeamAnnouncements(2);
  const now = DateTime.now();

  return (
    <section className="flex h-full min-h-[316px] flex-col rounded-2xl border border-[#e5e7eb] bg-surface-card p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold text-ink">Latest announcements</h2>
        <Link href="/announcements" className="shrink-0 text-sm font-medium whitespace-nowrap text-brand-strong">
          View all →
        </Link>
      </div>

      {!data ? (
        <p className="mt-5 text-sm text-ink-muted">Announcements couldn&apos;t be loaded. Refresh to try again.</p>
      ) : data.announcements.length === 0 ? (
        <div className="mt-5 flex flex-col items-start gap-3">
          <p className="text-sm text-ink-muted">Nothing posted to {data.team.name} yet.</p>
          <Link href="/announcements/new" className="text-sm font-medium text-brand-strong">
            Post the first announcement →
          </Link>
        </div>
      ) : (
        <ul className="mt-5 space-y-5">
          {data.announcements.map((a) => (
            <li key={a.id}>
              <p className="text-sm font-medium text-ink">
                {a.authorName} · {postedLabel(a.createdAt, now, data.team.timeZone)}
                {a.editedAt && " (edited)"}
              </p>
              <p className="mt-1 line-clamp-2 text-sm break-words text-ink-muted">{a.title ?? a.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
