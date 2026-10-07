import HeroGrid from "./HeroGrid";
import { CheckIcon, CopyIcon } from "./icons";
import { MARKED_HOURS } from "./data";

const fieldLabel = "block text-xs font-medium text-ink";
const field =
  "mt-1.5 h-9 w-full rounded-md border border-line bg-white px-3 text-sm text-ink";

export default function Hero() {
  return (
    <section className="bg-white">
      <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-24">
        <div>
          <p className="text-sm font-medium text-brand">
            Designed for Real Teams &amp; Real Issues.
          </p>
          <h1 className="mt-4 text-4xl leading-[1.08] font-bold tracking-tight text-ink text-balance sm:text-5xl lg:text-[3.4rem]">
            Stop texting your team.
            <br />
            Start scheduling smarter.
          </h1>
          <p className="mt-5 max-w-md text-base text-ink-muted">
            Find a time that works, share the schedule, and stop chasing people
            across five apps.
          </p>
          <p className="mt-7 inline-flex items-center gap-2 rounded-full bg-brand-subtle px-3 py-1.5 text-sm font-medium text-brand">
            <CheckIcon className="size-4" />
            No account needed to start
          </p>
        </div>

        {/* Presentational preview of the scheduling flow. Controls are inert on
            the landing page — the live flow is the event page. */}
        <div className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6">
          <div>
            <span className={fieldLabel}>What are you scheduling?</span>
            <p className={`${field} flex items-center`}>Scrum 1 standup</p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <span className={fieldLabel}>Your name</span>
              <p className={`${field} flex items-center`}>Riley Chen</p>
            </div>
            <div>
              <span className={fieldLabel}>Which week?</span>
              <p className={`${field} flex items-center`}>Week of 20 April</p>
            </div>
            <div>
              <span className={fieldLabel}>Slot size</span>
              <p className={`${field} flex items-center`}>1 hour</p>
            </div>
          </div>

          <p className="mt-5 text-sm font-semibold text-ink">
            Now drag across the times you are free
          </p>

          <div className="mt-3">
            <HeroGrid />
          </div>

          <p className="mt-3 text-sm font-medium text-brand">
            {MARKED_HOURS} hours marked
          </p>

          <p className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand text-sm font-medium text-white">
            <CopyIcon className="size-4" />
            Create &amp; Copy Link
          </p>
          <p className="mt-3 text-center text-xs text-ink-muted">
            No sign-up. Share the link and everyone adds their times on the same
            page.
          </p>

          <div className="mt-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <span className="text-xs text-ink-muted">
              or sign up to keep your events
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {["Sign Up with Google", "Sign Up with Microsoft"].map((l) => (
              <p
                key={l}
                className="flex h-11 items-center justify-center rounded-lg border border-line text-sm font-medium text-ink"
              >
                {l}
              </p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
