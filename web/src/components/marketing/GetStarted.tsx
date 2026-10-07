import Link from "next/link";
import { CheckIcon } from "./icons";
import { INTEGRATIONS } from "./data";

export default function GetStarted() {
  return (
    <section id="pricing" className="bg-white">
      <div className="mx-auto w-full max-w-3xl px-4 py-24 text-center sm:px-6">
        <p className="text-xs font-semibold tracking-widest text-brand uppercase">
          Get started
        </p>
        <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink text-balance sm:text-4xl">
          Start scheduling for free.
        </h2>
        <p className="mx-auto mt-4 max-w-md text-sm text-ink-muted">
          Create a poll, share one link, and get everyone&rsquo;s times back in
          minutes. Sign up free when you want to keep your events, teams and
          announcements in one place.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/signup"
            className="flex h-11 items-center rounded-full bg-brand px-6 text-sm font-medium text-white transition-colors hover:bg-brand-strong"
          >
            Get Started It&rsquo;s Free
          </Link>
          <Link
            href="#features"
            className="flex h-11 items-center rounded-full border border-line px-6 text-sm font-medium text-ink transition-colors hover:border-brand hover:text-brand"
          >
            See how it works
          </Link>
        </div>

        <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand-subtle px-3 py-1.5 text-sm font-medium text-brand">
          <CheckIcon className="size-4" />
          No account needed to start
        </p>

        <div className="mt-20">
          <p className="text-xs font-semibold tracking-widest text-brand uppercase">
            Integrations
          </p>
          <p className="mt-3 text-sm text-ink-muted">
            Works with the tools your team already has open.
          </p>
          <ul className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {INTEGRATIONS.map((name) => (
              <li
                key={name}
                className="rounded-xl border border-line bg-surface-card px-4 py-3 text-xs font-medium text-ink-muted"
              >
                {name}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
