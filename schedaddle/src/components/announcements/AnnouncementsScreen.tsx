import Image from "next/image";
import Link from "next/link";
import { DateTime } from "luxon";
import AppFooter from "@/components/app/AppFooter";
import AppHeader from "@/components/app/AppHeader";
import { notFound } from "next/navigation";
import { autoTranslate, deleteAnnouncement, editAnnouncement, postAnnouncement } from "@/app/(app)/announcements/actions";
import { loadTeamAnnouncements } from "@/lib/announcements/announcements-data";
import { canAutoTranslate } from "@/lib/announcements/translate-server";
import AnnouncementCard from "./AnnouncementCard";
import ComposeAnnouncement from "./ComposeAnnouncement";

const PRIMARY = "rounded-[8px] bg-brand px-[20px] py-[12px] text-[15px] font-medium text-white hover:bg-brand-strong";

/**
 * Announcements (Figma "Announcements" and "Announcements - Empty"). PB-17.
 *
 * Shared by /announcements and /announcements/new; the second opens the
 * New Announcement dialog over the feed, so Post the First Announcement and
 * + New Announcement are plain links. Both carry data-compose-opener so focus
 * goes back to them when the dialog closes.
 *
 * /announcements/<id>/edit opens the same dialog on the member's own post.
 */
export default async function AnnouncementsScreen({ composing, editingId }: { composing: boolean; editingId?: string }) {
  const data = await loadTeamAnnouncements();
  const now = DateTime.now();
  const editing = editingId ? data?.announcements.find((a) => a.id === editingId && a.mine) : undefined;
  // Someone else's post, a deleted one, or a made-up ID.
  if (data && editingId && !editing) notFound();
  const translate = data && canAutoTranslate() ? autoTranslate.bind(null, data.team.id) : undefined;

  return (
    <div className="flex min-h-screen flex-col gap-[24px] px-[24px] py-[32px] lg:p-[48px]">
      <AppHeader page="Announcements" />

      <div className="flex flex-wrap items-center justify-between gap-[16px]">
        <div className="flex flex-col gap-[5px]">
          <h1 className="text-[36px] leading-[44px] font-bold text-ink">Announcements</h1>
          <p className="text-[15px] text-ink-muted">Persistent team-wide posts for everyone in {data?.team.name ?? "your team"}.</p>
        </div>
        {data && data.announcements.length > 0 && (
          <Link href="/announcements/new" data-compose-opener className={PRIMARY}>
            + New Announcement
          </Link>
        )}
      </div>

      {!data ? (
        <section role="alert" className="rounded-[16px] border border-line bg-surface-card p-[24px]">
          <h2 className="text-[20px] leading-[28px] font-semibold text-ink">We couldn&apos;t load announcements</h2>
          <p className="mt-[6px] text-[14px] text-ink-muted">
            {composing && "New announcements can't be posted until they load. "}
            Refresh the page to try again. If it keeps happening, the database may be missing migration 014.
          </p>
        </section>
      ) : data.announcements.length === 0 ? (
        <section className="flex flex-col items-center gap-[12px] rounded-[16px] border border-dashed border-[#c9d8ce] bg-surface-card px-[24px] py-[56px] text-center">
          <span className="flex size-[52px] items-center justify-center rounded-full bg-white">
            <Image src="/figma/glyph-announcements.svg" alt="" width={24} height={24} />
          </span>
          <h2 className="text-[20px] font-semibold text-ink">No announcements yet</h2>
          <p className="max-w-[400px] text-[14px] text-ink-muted">
            Post an update and everyone in {data.team.name} sees it - no chasing people in a group chat.
          </p>
          <Link href="/announcements/new" data-compose-opener className={`mt-[4px] ${PRIMARY}`}>
            Post the First Announcement
          </Link>
        </section>
      ) : (
        <ol aria-label={`${data.team.name} announcements, newest first`} className="flex flex-col gap-[16px]">
          {data.announcements.map((announcement) => (
            <li key={announcement.id}>
              <AnnouncementCard
                announcement={announcement}
                now={now}
                timeZone={data.team.timeZone}
                deleteAction={announcement.mine ? deleteAnnouncement.bind(null, data.team.id, announcement.id) : undefined}
              />
            </li>
          ))}
        </ol>
      )}

      {composing && data && (
        <ComposeAnnouncement
          teamName={data.team.name}
          action={postAnnouncement.bind(null, data.team.id)}
          // Only offered when the server has a translation key (ANTHROPIC_API_KEY).
          translate={translate}
        />
      )}
      {editing && data && (
        <ComposeAnnouncement
          key={editing.id}
          teamName={data.team.name}
          action={editAnnouncement.bind(null, data.team.id, editing.id)}
          editing={editing}
          translate={translate}
        />
      )}

      <div className="flex-1" />
      <AppFooter />
    </div>
  );
}
