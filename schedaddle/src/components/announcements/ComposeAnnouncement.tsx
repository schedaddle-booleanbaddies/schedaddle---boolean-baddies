"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { PostAnnouncementResult } from "@/app/(app)/announcements/actions";
import { announcementProblem, BODY_MAX, LANGUAGES, languageName, TITLE_MAX } from "@/lib/announcements/announcements";

type Action = (previous: PostAnnouncementResult, formData: FormData) => Promise<PostAnnouncementResult>;

const LABEL = "text-[14px] font-medium text-[#1a1d29]";
const CONTROL =
  "w-full rounded-[8px] border border-[#dce5df] bg-[#f6f7f9] px-[14px] py-[12px] text-[15px] text-[#1a1d29] placeholder:text-[#8b919c] focus:border-[#2f7d4f] focus:bg-white focus:outline-none";

/**
 * New Announcement dialog (Figma "Compose Announcement"). PB-17 AC 1 and AC 4.
 *
 * A blank message is stopped here with an explanation, and again by the post
 * action and the database, so nothing is ever created from it.
 *
 * The second language is written by the author; Auto-translate needs a
 * translation service, so it isn't built yet. Pin to top is left out because
 * it would break AC 2's newest-first order.
 */
export default function ComposeAnnouncement({ teamName, action }: { teamName: string; action: Action }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [secondOn, setSecondOn] = useState(false);
  const [language, setLanguage] = useState<string>(LANGUAGES[0].code);
  const [secondBody, setSecondBody] = useState("");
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(26,29,41,0.45)] px-[16px] py-[24px]">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="compose-title"
        noValidate
        onKeyDown={(event) => {
          if (event.key === "Escape" && !posting) router.push("/announcements");
        }}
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
        className="flex max-h-full w-full max-w-[520px] flex-col gap-[20px] overflow-y-auto rounded-[16px] border border-[#e5e7eb] bg-white p-[24px] shadow-[0px_8px_24px_0px_rgba(20,32,26,0.16)] sm:p-[32px]"
      >
        <div className="flex flex-col gap-[6px]">
          <h2 id="compose-title" className="text-[36px] leading-[44px] font-bold text-[#1a1d29]">
            New Announcement
          </h2>
          <p className="text-[14px] text-[#676e7c]">Posted to all members of {teamName}.</p>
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

        <div className="flex flex-col gap-[12px] rounded-[10px] border border-[#dce5df] bg-[#f4f8f5] p-[16px]">
          <div className="flex items-center gap-[12px]">
            <button
              type="button"
              role="switch"
              aria-checked={secondOn}
              aria-labelledby="second-language-label"
              onClick={() => {
                setSecondOn((on) => !on);
                edited();
              }}
              className={`flex h-[22px] w-[40px] shrink-0 items-center rounded-[11px] px-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f7d4f] ${
                secondOn ? "justify-end bg-[#2f7d4f]" : "justify-start bg-[#dce5df]"
              }`}
            >
              <span className="size-[18px] rounded-[9px] bg-white" />
            </button>
            {secondOn && <input type="hidden" name="secondOn" value="on" />}
            <span className="flex min-w-0 flex-1 flex-col">
              <span id="second-language-label" className="text-[14px] font-medium text-[#1a1d29]">
                Also send in another language
              </span>
              <span className="text-[12px] text-[#676e7c]">Both versions go out as one announcement</span>
            </span>
            <div className="relative shrink-0">
              <select
                name="secondLanguage"
                aria-label="Second language"
                value={language}
                disabled={!secondOn}
                onChange={(event) => {
                  setLanguage(event.target.value);
                  edited();
                }}
                className="appearance-none rounded-[8px] border border-[#dce5df] bg-white py-[8px] pr-[32px] pl-[12px] text-[14px] text-[#1a1d29] focus:border-[#2f7d4f] focus:outline-none disabled:opacity-60"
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
                <span className="text-[13px] font-medium text-[#1a1d29]">Message · {languageName(language)}</span>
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
                  className="w-full resize-y rounded-[8px] border border-[#dce5df] bg-white px-[14px] py-[10px] text-[14px] text-[#1a1d29] placeholder:text-[#8b919c] focus:border-[#2f7d4f] focus:outline-none"
                />
              </label>
              <p className="flex items-start gap-[8px] text-[12px] text-[#676e7c]">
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
          <Link
            href="/announcements"
            aria-disabled={posting}
            className="rounded-[8px] border-[1.5px] border-[#1a1d29] bg-white px-[24px] py-[11px] text-[14px] font-medium text-[#1a1d29] hover:bg-[#f8faf8]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={posting}
            className="rounded-[8px] bg-[#2f7d4f] px-[24px] py-[12px] text-[14px] font-medium text-white hover:bg-[#24603c] disabled:opacity-70"
          >
            {posting ? "Posting…" : "Post"}
          </button>
        </div>
      </form>
    </div>
  );
}
