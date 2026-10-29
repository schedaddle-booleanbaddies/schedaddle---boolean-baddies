"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { joinTeam } from "@/app/(app)/teams/actions";
import Dialog from "@/components/app/Dialog";
import { INVITE_CODE_INPUT_MAX, inviteCodeProblem } from "@/lib/teams/invites";

const LABEL = "text-[14px] font-medium text-ink";
const CONTROL =
  "w-full rounded-[8px] border px-[14px] py-[12px] text-[15px] text-ink placeholder:text-ink-muted focus:outline-none";
// Figma "Join Team - Expired Code": a red border and tint, with the reason in words under the field.
const CONTROL_OK = "border-line bg-[#f6f7f9] focus:border-brand focus:bg-white";
// The tint stays while focused: the field takes focus after each refusal.
const CONTROL_PROBLEM = "border-[#c24141] bg-[#fdf3f3] focus:border-[#8a1c1c]";
const CANCEL =
  "rounded-[8px] border-[1.5px] border-ink bg-white px-[24px] py-[11px] text-[14px] font-medium text-ink hover:bg-surface-subtle disabled:opacity-60";

/**
 * Join a Team (Figma "Join a Team"). PB-19 AC 2 and AC 3.
 *
 * Whoever enters a team's invite code joins it as a member, under their
 * account name. A code that doesn't match a team, was replaced or has
 * expired adds nobody, and join_team_with_code (migration 019) says which,
 * under the field. An invite link (/teams/join?code=…) fills the code in,
 * but joining still takes a click. Signed out, the dialog asks the user to
 * sign in first (`signIn` holds the sign-in buttons, which come back here
 * with the code). The Figma's Request a New Code isn't built: there's no
 * way to reach an admin yet.
 */
export default function JoinTeamDialog({
  code: linkCode,
  signedIn,
  signIn,
  signInMessage,
}: {
  /** From the invite link, or empty. */
  code: string;
  signedIn: boolean;
  signIn?: ReactNode;
  /** What the signed-out variant asks for: signing in, or signing in again (a session from before PB-18). */
  signInMessage: string;
}) {
  const router = useRouter();
  const [code, setCode] = useState(linkCode);
  const [shownProblem, setShownProblem] = useState<string | null>(null);
  const [result, submit, joining] = useActionState(joinTeam, null);
  // A refusal stays until the code is edited.
  const [resultShown, setResultShown] = useState(false);
  const codeInput = useRef<HTMLInputElement>(null);

  // On open, and after each refusal, so the code can be fixed straight away.
  useEffect(() => codeInput.current?.focus(), [result]);

  // Emptied while joining, so the same refusal is announced again if it comes back.
  const message = shownProblem ?? (resultShown && !joining ? (result?.message ?? null) : null);

  function close() {
    router.push("/teams");
  }

  return (
    <Dialog
      labelledBy="join-team-title"
      describedBy="join-team-subtitle"
      onClose={close}
      closeDisabled={joining}
      // The page changes on close, so the link that opened this is replaced. After joining, the notice
      // saying so takes focus; signed out there's no Join a Team link, and the sign-in buttons do.
      returnFocusTo="[data-team-joined], [data-join-team-opener], [data-team-sign-in] button"
      className="shadow-[0px_8px_24px_0px_rgba(20,32,26,0.16)]"
    >
      <div className="flex flex-col gap-[6px]">
        <h2 id="join-team-title" className="text-[30px] leading-[38px] font-bold text-ink sm:text-[36px] sm:leading-[44px]">
          Join a Team
        </h2>
        <p id="join-team-subtitle" className="text-[14px] text-ink-muted">
          {signedIn ? "Enter an invite code from your team admin." : signInMessage}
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
            if (joining) return;
            const problem = inviteCodeProblem(code);
            setShownProblem(problem);
            if (problem) {
              codeInput.current?.focus();
              return;
            }
            const formData = new FormData(event.currentTarget);
            setResultShown(true);
            startTransition(() => submit(formData));
          }}
          className="mt-[20px] flex flex-col gap-[20px]"
        >
          <div className="flex flex-col gap-[10px]">
            <label className="flex flex-col gap-[8px]">
              <span className={LABEL}>Invite code</span>
              <input
                ref={codeInput}
                name="code"
                value={code}
                maxLength={INVITE_CODE_INPUT_MAX}
                required
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={message ? true : undefined}
                aria-describedby={message ? "join-team-error" : "join-team-hint"}
                onChange={(event) => {
                  setCode(event.target.value);
                  setShownProblem(null);
                  setResultShown(false);
                }}
                placeholder="e.g. SCRUM1-A4F2-K9QM"
                className={`${CONTROL} ${message ? CONTROL_PROBLEM : CONTROL_OK}`}
              />
            </label>
            {/* Always there, so screen readers announce each refusal as it appears. Otherwise the hint shows. */}
            <p id="join-team-error" role="alert" className="text-[12px] text-[#8a1c1c] empty:hidden">
              {message}
            </p>
            {!message && (
              <p id="join-team-hint" className="text-[12px] text-ink-muted">
                Codes are case-insensitive and expire after 7 days.
              </p>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-[12px]">
            {/* A button, not a link, so it really is disabled while joining. */}
            <button type="button" onClick={close} disabled={joining} className={CANCEL}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={joining}
              className="rounded-[8px] bg-brand px-[24px] py-[12px] text-[14px] font-medium text-white hover:bg-brand-strong disabled:opacity-70"
            >
              {joining ? "Joining…" : "Join"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
