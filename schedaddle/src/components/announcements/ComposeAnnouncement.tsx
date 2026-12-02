"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from "react";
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
import type { TranslateResult } from "@/lib/announcements/translation";

type Action = (previous: PostAnnouncementResult, formData: FormData) => Promise<PostAnnouncementResult>;
type Translate = (english: string, language: string) => Promise<TranslateResult>;

/** The Figma's translate glyph ("文A"), drawn inline in the brand green. */
function TranslateIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M4 5h9M8.5 3v2M6 5c1 4 4 7 7 8M11 5c-1 4-4 7-7 8" stroke="#2f7d4f" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12.5 21l4-9 4 9M14 18h5" stroke="#2f7d4f" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const LABEL = "text-[14px] font-medium text-ink";
const CONTROL =
  "w-full rounded-[8px] border border-line bg-[#f6f7f9] px-[14px] py-[12px] text-[15px] text-ink placeholder:text-[#5e6471] focus:border-brand focus:bg-white focus:outline-none";

/**
 * New Announcement dialog (Figma "Compose Announcement"). PB-17 AC 1 and AC 4.
 * With `editing`, the same dialog changes the member's own post instead.
 *
 * A blank message is stopped here with an explanation, and again by the post
 * action and the database, so nothing is ever created from it.
 *
 * The second language can be written by the author, or filled in with
 * Auto-translate (Claude, through the autoTranslate server action) and then
 * checked and edited before posting. `translate` is missing when the server
 * has no translation key, and so is the button. Pin to top is left out
 * because it would break AC 2's newest-first order.
 */
export default function ComposeAnnouncement({
  teamName,
  action,
  editing,
  translate,
}: {
  teamName: string;
  action: Action;
  /** The post being edited; omitted for a new one. */
  editing?: Announcement;
  translate?: Translate;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(editing?.title ?? "");
  const [body, setBody] = useState(editing?.body ?? "");
  const [secondOn, setSecondOn] = useState(Boolean(editing?.second));
  const [language, setLanguage] = useState<string>(editing?.second?.language ?? LANGUAGES[0].code);
  const [secondBody, setSecondBody] = useState(editing?.second?.body ?? "");
  const [translating, startTranslating] = useTransition();
  // Shown under the second message: Auto-translate's problems, or a reminder to check it.
  const [translateNote, setTranslateNote] = useState<{ error: boolean; text: string } | null>(null);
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
                  setTranslateNote(null);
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
              <div className="flex flex-col gap-[8px]">
                <div className="flex flex-wrap items-center justify-between gap-[8px]">
                  <label htmlFor="compose-second-body" className="text-[13px] font-medium text-ink">
                    Message · {languageName(language)}
                  </label>
                  {translate && (
                    // Figma: the small "Auto-translate" button beside the label.
                    <button
                      type="button"
                      disabled={translating || posting || !body.trim()}
                      title={body.trim() ? undefined : "Write the English message first"}
                      onClick={() => {
                        setTranslateNote(null);
                        startTranslating(async () => {
                          const result = await translate(body, language);
                          if (result.ok) {
                            setSecondBody(result.text);
                            edited();
                            setTranslateNote({ error: false, text: "Translated automatically. Check it before posting." });
                          } else {
                            setTranslateNote({ error: true, text: result.message });
                          }
                        });
                      }}
                      className="flex items-center gap-[6px] rounded-[6px] border border-line bg-white px-[10px] py-[5px] text-[12px] font-medium text-brand-text hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <TranslateIcon />
                      {translating ? "Translating…" : "Auto-translate"}
                    </button>
                  )}
                </div>
                <textarea
                  id="compose-second-body"
                  ref={secondInput}
                  name="secondBody"
                  value={secondBody}
                  maxLength={BODY_MAX}
                  rows={2}
                  aria-busy={translating || undefined}
                  aria-describedby={translateNote ? "compose-translate-note" : undefined}
                  aria-invalid={shownProblem && body.trim() && !secondBody.trim() ? true : undefined}
                  onChange={(event) => {
                    setSecondBody(event.target.value);
                    edited();
                  }}
                  placeholder={`The same message in ${languageName(language)}`}
                  className="w-full resize-y rounded-[8px] border border-line bg-white px-[14px] py-[10px] text-[14px] text-ink placeholder:text-[#5e6471] focus:border-brand focus:outline-none"
                />
                {translateNote && (
                  <p
                    id="compose-translate-note"
                    role={translateNote.error ? "alert" : "status"}
                    className={`text-[12px] ${translateNote.error ? "text-[#8a1c1c]" : "text-ink-muted"}`}
                  >
                    {translateNote.text}
                  </p>
                )}
              </div>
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
