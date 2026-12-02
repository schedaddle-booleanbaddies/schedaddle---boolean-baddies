import Image from "next/image";
import Link from "next/link";
import { DateTime } from "luxon";
import type { PostAnnouncementResult } from "@/app/(app)/announcements/actions";
import { avatarTint, initialOf, languageName, postedLabel, type Announcement } from "@/lib/announcements/announcements";
import { roleLabel } from "@/lib/teams/roles";
import DeleteAnnouncementButton from "./DeleteAnnouncementButton";

/**
 * One post in the Announcements feed (Figma "Announcements"). PB-17.
 *
 * Reply and Contact Host in the Figma aren't part of PB-17's acceptance
 * criteria, so they aren't built yet. The author also gets Edit and Delete
 * on their own posts, and an edited post says so.
 */
export default function AnnouncementCard({
  announcement,
  now,
  timeZone,
  deleteAction,
}: {
  announcement: Announcement;
  now: DateTime;
  timeZone: string;
  /** deleteAnnouncement bound to this post; only for the author's own posts. */
  deleteAction?: (previous: PostAnnouncementResult, formData: FormData) => Promise<PostAnnouncementResult>;
}) {
  const { id, authorName, authorRole, title, body, second, createdAt, editedAt, mine } = announcement;
  const label = title ?? (body.length > 40 ? `${body.slice(0, 40)}…` : body);

  return (
    <article className="flex gap-[16px] rounded-[12px] border border-line bg-surface-card px-[20px] py-[20px] shadow-[0px_1px_3px_1px_rgba(20,32,26,0.04),0px_1px_2px_0px_rgba(20,32,26,0.06)]">
      <span
        aria-hidden="true"
        style={{ background: avatarTint(authorName) }}
        className="flex size-[32px] shrink-0 items-center justify-center rounded-full text-[13px] font-medium text-ink"
      >
        {initialOf(authorName)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[8px]">
        <p className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px] pt-[6px] text-[14px]">
          <span className="font-medium text-ink">
            {authorName}
            {(authorRole === "admin" || authorRole === "manager") && ` (${roleLabel(authorRole)})`}
          </span>
          <span aria-hidden="true" className="text-[12px] text-ink-muted">
            ·
          </span>
          <time dateTime={createdAt} className="text-[12px] text-ink-muted">
            {postedLabel(createdAt, now, timeZone)}
          </time>
          {editedAt && (
            <time
              dateTime={editedAt}
              title={`Edited ${DateTime.fromISO(editedAt).setZone(timeZone).toFormat("LLL d, HH:mm")}`}
              className="text-[12px] text-ink-muted"
            >
              (edited)
            </time>
          )}
          {second && (
            <span className="rounded-full bg-[#e4f0e8] px-[8px] py-[2px] text-[10px] font-semibold tracking-[0.04em] text-brand-text">
              EN + {second.language.toUpperCase()}
            </span>
          )}
          {mine && (
            <span className="ml-auto flex items-center gap-[2px]">
              <Link
                href={`/announcements/${id}/edit`}
                data-edit-opener={id}
                className="rounded-[6px] px-[8px] py-[4px] text-[12px] font-medium text-brand-strong hover:bg-surface-subtle"
              >
                Edit<span className="sr-only"> announcement: {label}</span>
              </Link>
              {deleteAction && <DeleteAnnouncementButton action={deleteAction} announcementId={id} label={label} />}
            </span>
          )}
        </p>
        {title && <h2 className="text-[16px] font-semibold text-ink">{title}</h2>}
        <p className="text-[16px] break-words whitespace-pre-line text-ink">{body}</p>
        {second && (
          <div lang={second.language} className="mt-[6px] flex flex-col gap-[10px]">
            <div className="flex items-center gap-[10px]">
              <span className="flex items-center gap-[6px] rounded-full border border-line bg-[#eef1ef] px-[8px] py-[2px] text-[10px] font-semibold tracking-[0.08em] text-ink-muted uppercase">
                <Image src="/figma/booking-host-globe.svg" alt="" width={11} height={11} />
                {languageName(second.language)}
              </span>
              <span aria-hidden="true" className="h-px flex-1 bg-line" />
            </div>
            <p className="text-[16px] break-words whitespace-pre-line text-ink">{second.body}</p>
          </div>
        )}
      </div>
    </article>
  );
}
