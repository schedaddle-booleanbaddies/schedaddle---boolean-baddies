"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { createTeam } from "@/app/(app)/teams/actions";
import Dialog from "@/components/app/Dialog";
import { createTeamProblem, TEAM_DESCRIPTION_MAX, TEAM_NAME_MAX } from "@/lib/teams/roles";

const LABEL = "text-[14px] font-medium text-ink";
const CONTROL =
  "w-full rounded-[8px] border border-line bg-[#f6f7f9] px-[14px] py-[12px] text-[15px] text-ink placeholder:text-ink-muted focus:border-brand focus:bg-white focus:outline-none";
const CANCEL =
  "rounded-[8px] border-[1.5px] border-ink bg-white px-[24px] py-[11px] text-[14px] font-medium text-ink hover:bg-surface-subtle disabled:opacity-60";

/**
 * Create a Team dialog (Figma "Create Team"). PB-18 AC 1.
 *
 * Whoever creates a team is its admin, so the Figma's "Make me the admin"
 * box isn't built. Nor is "Invite members": there's no email service yet,
 * so Invite Members opens next with the new team's code (PB-19). Signed
 * out, the dialog asks the user to sign in first (`signIn` holds the
 * sign-in buttons), since a team belongs to an account.
 */
export default function CreateTeamDialog({
  signedIn,
  signIn,
  signInMessage,
}: {
  signedIn: boolean;
  signIn?: ReactNode;
  /** What the signed-out variant asks for: signing in, or signing in again (a session from before PB-18). */
  signInMessage: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [shownProblem, setShownProblem] = useState<string | null>(null);
  const [result, submit, creating] = useActionState(createTeam, null);
  const nameInput = useRef<HTMLInputElement>(null);
  const descriptionInput = useRef<HTMLTextAreaElement>(null);

  useEffect(() => nameInput.current?.focus(), []);

  const message = shownProblem ?? (result && !result.ok ? result.message : null);
  // Which field the problem is with, while it's shown.
  const nameProblem = shownProblem !== null && createTeamProblem(name, "") !== null;
  const descriptionProblem = shownProblem !== null && !nameProblem;

  function edited() {
    if (shownProblem) setShownProblem(null);
  }

  function close() {
    router.push("/teams");
  }

  return (
    <Dialog
      labelledBy="create-team-title"
      describedBy="create-team-subtitle"
      onClose={close}
      closeDisabled={creating}
      // The page changes on close, so the link that opened this is replaced.
      // Signed out there's no Create Team link; the notice's sign-in buttons take focus instead.
      returnFocusTo="[data-create-team-opener], [data-team-sign-in] button"
      className="shadow-[0px_8px_24px_0px_rgba(20,32,26,0.16)]"
    >
      <div className="flex flex-col gap-[6px]">
        <h2 id="create-team-title" className="text-[30px] leading-[38px] font-bold text-ink sm:text-[36px] sm:leading-[44px]">
          Create a Team
        </h2>
        <p id="create-team-subtitle" className="text-[14px] text-ink-muted">
          {signedIn ? "You'll be the admin." : signInMessage}
        </p>
      </div>

      {!signedIn ? (
        <div className="mt-[20px] flex flex-col gap-[20px]">
          <div className="flex flex-col gap-[10px]">{signIn}</div>
          <div className="flex justify-end">
            <button type="button" onClick={close} className={CANCEL}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (creating) return;
            const problem = createTeamProblem(name, description);
            setShownProblem(problem);
            if (problem) {
              (createTeamProblem(name, "") ? nameInput : descriptionInput).current?.focus();
              return;
            }
            const formData = new FormData(event.currentTarget);
            startTransition(() => submit(formData));
          }}
          className="mt-[20px] flex flex-col gap-[20px]"
        >
          <label className="flex flex-col gap-[8px]">
            <span className={LABEL}>Team name</span>
            <input
              ref={nameInput}
              name="name"
              value={name}
              maxLength={TEAM_NAME_MAX}
              required
              autoComplete="off"
              aria-invalid={nameProblem ? true : undefined}
              aria-describedby={message && !descriptionProblem ? "create-team-error" : undefined}
              onChange={(event) => {
                setName(event.target.value);
                edited();
              }}
              placeholder="e.g. Scrum 1"
              className={CONTROL}
            />
          </label>

          <label className="flex flex-col gap-[8px]">
            <span className="flex items-baseline gap-[6px]">
              <span className={LABEL}>Description</span>
              <span className="text-[12px] text-ink-muted">(optional)</span>
            </span>
            <textarea
              ref={descriptionInput}
              name="description"
              value={description}
              maxLength={TEAM_DESCRIPTION_MAX}
              rows={2}
              aria-invalid={descriptionProblem ? true : undefined}
              aria-describedby={descriptionProblem ? "create-team-error" : undefined}
              onChange={(event) => {
                setDescription(event.target.value);
                edited();
              }}
              placeholder="Short blurb to help members find the right team."
              className={`${CONTROL} resize-y`}
            />
          </label>

          {message && (
            <p id="create-team-error" role="alert" className="text-[14px] text-[#8a1c1c]">
              {message}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-[12px]">
            {/* A button, not a link, so it really is disabled while creating. */}
            <button type="button" onClick={close} disabled={creating} className={CANCEL}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-[8px] bg-brand px-[24px] py-[12px] text-[14px] font-medium text-white hover:bg-brand-strong disabled:opacity-70"
            >
              {creating ? "Creating…" : "Create Team"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
