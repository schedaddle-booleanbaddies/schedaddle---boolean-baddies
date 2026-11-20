"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { PostAnnouncementResult } from "@/app/(app)/announcements/actions";
import Dialog from "@/components/app/Dialog";
import Switch from "@/components/app/Switch";
import {
  announcementProblem,
  BODY_MAX,
  LANGUAGES,
  languageName,
  TITLE_MAX,
  type Announcement,
} from "@/lib/announcements/announcements";

type Action = (previous: PostAnnouncementResult, formData: FormData) => Promise<PostAnnouncementResult>;

const LABEL = "text-[14px] font-medium text-ink";
const CONTROL =
  "w-full rounded-[8px] border border-line bg-[#f6f7f9] px-[14px] py-[12px] text-[15px] text-ink placeholder:text-[#8b919c] focus:border-brand focus:bg-white focus:outline-none";

/**
 * New Announcement dialog (Figma "Compose Announcement"). PB-17 AC 1 and AC 4.
 * With `editing`, the same dialog changes the member's own post instead.
 *
 * A blank message is stopped here with an explanation, and again by the post
 * action and the database, so nothing is ever created from it.
 *
 * The second language is written by the author; Auto-translate needs a
 * translation service, so it isn't built yet. Pin to top is left out because
 * it would break AC 2's newest-first order.
 */
export default function ComposeAnnouncement({
  teamName,
  action,
  editing,
}: {
  teamName: string;
  action: Action;
  /** The post being edited; omitted for a new one. */
  editing?: Announcement;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(editing?.title ?? "");
  const [body, setBody] = useState(editing?.body ?? "");
  const [secondOn, setSecondOn] = useState(Boolean(editing?.second));
  const [language, setLanguage] = useState<string>(editing?.second?.language ?? LANGUAGES[0].code);
  const [secondBody, setSecondBody] = useState(editing?.second?.body ?? "");
  const [shownProblem, setShownProblem] = useState<string | null>(null);
  const [result, submit, posting] = useActionState(action, null);
  const titleInput = useRef<HTMLInputElement>(null);
  const bodyInput = useRef<HTMLTextAreaElement>(null);
  const secondInput = useRef<HTMLTextAreaElement>(null);

  useEffect(() => titleInput.current?.focus(), []);

  const message = shownProblem ?? (result && !result.ok ? result.message : null);
  const second = secondOn ? { language, body: secondBody } : null;

  function edited() {
    if (shownProblem) setShownProblem(null);
  }

  function close() {
    router.push("/announcements");
  }

  return (
    <Dialog
      labelledBy="compose-title"
      onClose={close}
      closeDisabled={posting}
      // The page changes on close, so the button that opened this is replaced.
      returnFocusTo={editing ? `[data-edit-opener="${editing.id}"]` : "[data-compose-opener]"}
      className="shadow-[0px_8px_24px_0px_rgba(20,32,26,0.16)]"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (posting) return;
          const problem = announcementProblem(title, body, second);
          setShownProblem(problem);
          if (problem) {
            (body.trim() ? secondInput : bodyInput).current?.focus();
            return;
          }
          const formData = new FormData(event.currentTarget);
          startTransition(() => submit(formData));
        }}
        className="flex flex-col gap-[20px]"
      >
        <div className="flex flex-col gap-[6px]">
          <h2 id="compose-title" className="text-[30px] leading-[38px] font-bold text-ink sm:text-[36px] sm:leading-[44px]">
            {editing ? "Edit Announcement" : "New Announcement"}
          </h2>
          <p className="text-[14px] text-ink-muted">
            {editing
              ? `Everyone in ${teamName} sees the change, marked (edited).`
              : `Posted to all members of ${teamName}.`}
          </p>
        </div>

        <label className="flex flex-col gap-[8px]">
          <span className={LABEL}>Title</span>
          <input
            ref={titleInput}
            name="title"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Reminder: standup moved to 9:15am"
            className={CONTROL}
          />
        </label>

        <label className="flex flex-col gap-[8px]">
          <span className={LABEL}>Message · English</span>
          <textarea
            ref={bodyInput}
            name="body"
            value={body}
            maxLength={BODY_MAX}
            rows={3}
            required
            aria-invalid={shownProblem && !body.trim() ? true : undefined}
            aria-describedby={message ? "compose-error" : undefined}
            onChange={(event) => {
              setBody(event.target.value);
              edited();
            }}
            placeholder="Keep it brief. Everyone on the team will see it."
            className={`${CONTROL} resize-y`}
          />
        </label>

        <div className="flex flex-col gap-[12px] rounded-[10px] border border-line bg-surface-card p-[16px]">
          {/* On a phone the language picker drops under the switch instead of squeezing the text. */}
          <div className="flex flex-wrap items-center gap-[12px]">
            <div className="flex min-w-[220px] flex-1 items-center gap-[12px]">
              <Switch
                checked={secondOn}
                labelledBy="second-language-label"
                onChange={(on) => {
                  setSecondOn(on);
                  edited();
                }}
              />
              {secondOn && <input type="hidden" name="secondOn" value="on" />}
              <span className="flex min-w-0 flex-1 flex-col">
                <span id="second-language-label" className="text-[14px] font-medium text-ink">
                  Also send in another language
                </span>
                <span className="text-[12px] text-ink-muted">Both versions go out as one announcement</span>
              </span>
            </div>
            <div className="relative ml-auto shrink-0">
              <select
                name="secondLanguage"
                aria-label="Second language"
                value={language}
                disabled={!secondOn}
                onChange={(event) => {
                  setLanguage(event.target.value);
                  edited();
                }}
                className="appearance-none rounded-[8px] border border-line bg-white py-[8px] pr-[32px] pl-[12px] text-[14px] text-ink focus:border-brand focus:outline-none disabled:opacity-60"
              >
                {LANGUAGES.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.name}
                  </option>
                ))}
              </select>
              <Image
                src="/figma/icon-chevron-down.svg"
                alt=""
                width={12}
                height={12}
                className="pointer-events-none absolute top-1/2 right-[12px] -translate-y-1/2"
              />
            </div>
          </div>

          {secondOn && (
            <>
              <label className="flex flex-col gap-[8px]">
                <span className="text-[13px] font-medium text-ink">Message · {languageName(language)}</span>
                <textarea
                  ref={secondInput}
                  name="secondBody"
                  value={secondBody}
                  maxLength={BODY_MAX}
                  rows={2}
                  aria-invalid={shownProblem && body.trim() && !secondBody.trim() ? true : undefined}
                  onChange={(event) => {
                    setSecondBody(event.target.value);
                    edited();
                  }}
                  placeholder={`The same message in ${languageName(language)}`}
                  className="w-full resize-y rounded-[8px] border border-line bg-white px-[14px] py-[10px] text-[14px] text-ink placeholder:text-[#8b919c] focus:border-brand focus:outline-none"
                />
              </label>
              <p className="flex items-start gap-[8px] text-[12px] text-ink-muted">
                <Image src="/figma/booking-created-info.svg" alt="" width={14} height={14} className="mt-[1px] shrink-0" />
                Everyone receives one post containing both languages - no separate sends, and nobody is left out.
              </p>
            </>
          )}
        </div>

        {message && (
          <p id="compose-error" role="alert" className="text-[14px] text-[#8a1c1c]">
            {message}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-[12px]">
          {/* A button, not a link, so it really is disabled while posting. */}
          <button
            type="button"
            onClick={close}
            disabled={posting}
            className="rounded-[8px] border-[1.5px] border-ink bg-white px-[24px] py-[11px] text-[14px] font-medium text-ink hover:bg-surface-subtle disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={posting}
            className="rounded-[8px] bg-brand px-[24px] py-[12px] text-[14px] font-medium text-white hover:bg-brand-strong disabled:opacity-70"
          >
            {editing ? (posting ? "Saving…" : "Save Changes") : posting ? "Posting…" : "Post"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
